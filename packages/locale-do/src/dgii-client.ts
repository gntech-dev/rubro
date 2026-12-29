import type { DgiiEnvironment } from './ecf-xml.js';

export const DGII_ECF_BASE_URLS: Record<DgiiEnvironment, string> = {
  precert: 'https://ecf.dgii.gov.do/testecf',
  cert: 'https://ecf.dgii.gov.do/certecf',
  prod: 'https://ecf.dgii.gov.do/ecf',
};

export interface DgiiAuthTokenResponse {
  token: string;
  expira: string;
  expedido: string;
}

export interface DgiiSubmissionResponse {
  trackId: string;
  error?: string;
  mensaje?: string;
}

export interface DgiiTrackStatusResponse {
  trackId: string;
  codigo: string;
  estado: 'Aceptado' | 'Aceptado Condicional' | 'Rechazado' | 'En Proceso' | string;
  rnc: string;
  encf: string;
  secuenciaUtilizada: boolean;
  fechaRecepcion: string;
  mensajes: Array<{ valor: string; codigo: number }>;
}

export interface DgiiEcfClientOptions {
  environment: DgiiEnvironment;
  dryRun?: boolean;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Cliente HTTP ligero para los servicios web de Facturación Electrónica (e-CF) de DGII.
 * Compatible con navegador, Edge y Node.js (usa Fetch API estándar).
 */
export class DgiiEcfClient {
  private readonly baseUrl: string;
  private readonly dryRun: boolean;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: DgiiEcfClientOptions) {
    this.baseUrl = DGII_ECF_BASE_URLS[options.environment];
    this.dryRun = options.dryRun ?? false;
    this.timeoutMs = options.timeoutMs ?? 15000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async requestSeed(): Promise<string> {
    if (this.dryRun) {
      return `<?xml version="1.0" encoding="utf-8"?><SemillaModel><valor>DRY_RUN_SEED</valor><fecha>${new Date().toISOString()}</fecha></SemillaModel>`;
    }

    const res = await this.fetchWithTimeout(`${this.baseUrl}/autenticacion/api/autenticacion/semilla`);
    if (!res.ok) {
      throw new Error(`DGII requestSeed falló con HTTP ${res.status}`);
    }
    return res.text();
  }

  async authenticateWithSignedSeed(signedSeedXml: string): Promise<DgiiAuthTokenResponse> {
    if (this.dryRun) {
      const now = new Date();
      return {
        token: 'dry-run-dgii-token',
        expedido: now.toISOString(),
        expira: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      };
    }

    const formData = new FormData();
    formData.append('xml', new Blob([signedSeedXml], { type: 'text/xml' }), 'semilla-firmada.xml');

    const res = await this.fetchWithTimeout(
      `${this.baseUrl}/autenticacion/api/autenticacion/validarsemilla`,
      { method: 'POST', body: formData },
    );

    if (!res.ok) {
      throw new Error(`DGII authenticateWithSignedSeed falló con HTTP ${res.status}`);
    }

    return (await res.json()) as DgiiAuthTokenResponse;
  }

  async submitEcf(params: {
    token: string;
    signedXml: string;
    fileName: string;
  }): Promise<DgiiSubmissionResponse> {
    if (this.dryRun) {
      return {
        trackId: `DRY-${params.fileName.replace(/\.xml$/i, '')}`,
        mensaje: 'Simulación local aceptada en modo dry-run.',
      };
    }

    const formData = new FormData();
    formData.append('xml', new Blob([params.signedXml], { type: 'text/xml' }), params.fileName);

    const res = await this.fetchWithTimeout(`${this.baseUrl}/recepcion/api/facturaselectronicas`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${params.token}` },
      body: formData,
    });

    if (!res.ok) {
      throw new Error(`DGII submitEcf falló con HTTP ${res.status}`);
    }

    return (await res.json()) as DgiiSubmissionResponse;
  }

  async getTrackStatus(params: { token: string; trackId: string }): Promise<DgiiTrackStatusResponse> {
    if (this.dryRun) {
      return {
        trackId: params.trackId,
        codigo: '1',
        estado: 'Aceptado',
        rnc: '',
        encf: params.trackId.replace(/^DRY-/, ''),
        secuenciaUtilizada: true,
        fechaRecepcion: new Date().toISOString(),
        mensajes: [{ codigo: 1, valor: 'Comprobante aceptado (simulación dry-run).' }],
      };
    }

    const url = `${this.baseUrl}/consultaresultado/api/consultas/estado?trackid=${encodeURIComponent(
      params.trackId,
    )}`;
    const res = await this.fetchWithTimeout(url, {
      headers: { Authorization: `Bearer ${params.token}` },
    });

    if (!res.ok) {
      throw new Error(`DGII getTrackStatus falló con HTTP ${res.status}`);
    }

    return (await res.json()) as DgiiTrackStatusResponse;
  }

  private async fetchWithTimeout(url: string, init?: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      return await this.fetchImpl(url, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }
}
