"""Prueba destructiva local. Usar solo con una BD de laboratorio desechable."""
import os
import re
import uuid

import httpx
from playwright.sync_api import expect, sync_playwright

if os.environ.get("RUBRO_TEST_UI") != "1" or not __debug__:
    raise SystemExit("Se requiere RUBRO_TEST_UI=1 y Python sin -O")

api = httpx.Client(base_url="http://127.0.0.1:3001/v1/", trust_env=False)
web = "http://127.0.0.1:3000"
key = uuid.uuid4().hex[:8]
cashier = dict(email="cash-"+key+"@example.invalid", password=str(uuid.uuid4()))
owner = api.post("identity/auth/register", json=dict(
    email=key+"@example.invalid", password=str(uuid.uuid4()), name="Demo QA"))
owner.raise_for_status()
token = owner.json()["token"]
api.headers["Authorization"] = "Bearer " + token
company = "default-company"
if not api.get("fiscal/sequences").json():
    api.post("identity/company", json=dict(legalName="Empresa QA", taxId="101001577",
             electronicInvoicingEnabled=False)).raise_for_status()
    api.post("fiscal/sequences", json=dict(companyId=company, startNcf="B0200000001",
             endNcf="B0200000900", expiresAt="2099-12-31")).raise_for_status()
sale = api.post("sales/invoices", json=dict(companyId=company, documentType="B02",
    lines=[dict(name="Servicio QA", itemType="SERVICE", quantity="1",
                unitPrice="100", taxCategory="STANDARD")]))
sale.raise_for_status()
number = sale.json()["eNcf"]
titles = [
    "Resumen", "Punto de venta", "Facturación", "Clientes", "Productos y servicios",
    "Existencias y almacenes", "Proveedores", "Órdenes de compra", "Facturas de proveedores",
    "Tesorería y pagos", "Contabilidad", "Nómina y empleados", "Comprobantes fiscales",
    "Reportes fiscales", "Datos de la empresa", "Sucursales", "Usuarios y permisos",
    "Certificado digital", "Bitácora de auditoría", "Sesión activa", "Calculadoras locales",
]
forms = {
    3: ("+ Nuevo cliente", "Colmado La Esperanza SRL"),
    4: ("+ Nuevo artículo", "PROD-001"),
    5: ("+ Nuevo almacén", "ALM-01"),
    6: ("+ Nuevo proveedor", "Distribuidora Nacional SRL"),
    9: ("+ Nueva cuenta", "BPD-01"),
    11: ("+ Nuevo empleado", "Juan"),
}
errors = []


def check_response(response):
    if response.status == 404 and response.url.split("?")[0].endswith("/pos/sessions/active"):
        return
    if response.status >= 400:
        errors.append((response.status, response.url.split("?")[0]))


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
    page = browser.new_page()
    page.set_default_timeout(8000)
    page.add_init_script("localStorage.setItem('rubro_session_token','"+token+"')")
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", check_response)
    main = page.locator("main")

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url

    for width, height in [(1440, 940), (390, 844)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.goto(web, wait_until="networkidle")
        mobile = width == 390
        if mobile:
            click("Abrir menú")
            page.keyboard.press("Escape")
            expect(page.locator("#mobile-menu")).to_be_hidden()
        else:
            links = page.locator("nav:visible a").evaluate_all(
                'els => els.map(x => x.getAttribute("href"))')
            assert len(set(links)) == len(links) == len(titles)
        for i, link in enumerate(links):
            print(width, link, flush=True)
            if mobile:
                click("Abrir menú")
            page.locator(f'nav:visible a[href="{link}"]').first.click()
            page.wait_for_url(web + link)
            expect(main).to_contain_text(titles[i])
            expect(page.locator(f'nav a[href="{link}"]').first).to_have_attribute("aria-current", "page")
            page.wait_for_load_state("networkidle")
            fit()
            if i in (0, 2):
                with page.expect_download() as pdf:
                    main.get_by_role("button", name=re.compile("^Descargar PDF")).first.click()
                assert pdf.value.path().read_bytes().startswith(b"%PDF")
            if i == 1:
                expect(main).to_contain_text("Abre la caja")
                click("Abrir caja")
                expect(page.get_by_text("Fondo inicial", exact=False).first).to_be_visible()
                fit()
                page.keyboard.press("Escape")
            if i in forms:
                button, placeholder = forms[i]
                click(button)
                expect(page.get_by_placeholder(placeholder)).to_be_visible()
                fit()
                if not mobile and i == 3:
                    page.get_by_placeholder(placeholder).fill("Cliente "+key)
                    click("Guardar cliente")
                    expect(main).to_contain_text("creado correctamente")
                if not mobile and i == 5:
                    page.get_by_placeholder(placeholder).fill(key)
                    page.get_by_placeholder("Almacén Principal Santo Domingo").fill("Depósito "+key)
                    click("Guardar almacén")
                    expect(main).to_contain_text("creado correctamente")
                    click("± Ajuste de inventario")
                    for label in ("Almacén *", "Artículo *"):
                        select = main.get_by_label(label)
                        option = select.locator("option").filter(has_text=re.compile(key, re.I))
                        select.select_option(value=option.first.get_attribute("value"))
                    main.get_by_label("Cantidad *").fill("10")
                    main.get_by_label("Costo *").fill("50")
                    main.get_by_placeholder("Ej. Inventario inicial").fill("QA "+key)
                    click("Registrar movimiento")
                    expect(main).to_contain_text("Movimiento registrado")
                if not mobile and i == 6:
                    page.get_by_placeholder(placeholder).fill("Proveedor "+key)
                    main.locator("form select").first.select_option("FOREIGN")
                    page.get_by_placeholder("101001577").fill("QA-"+key)
                    click("Guardar proveedor")
                    expect(main).to_contain_text("creado correctamente")
                    def find_id(path, field, value):
                        rows = api.get(path, params={"companyId": company}).json()
                        return next(row["id"] for row in rows if row.get(field) == value)

                    supplier = find_id("suppliers", "taxId", "QA-"+key)
                    warehouse = find_id("inventory/warehouses", "name", "Depósito "+key)
                    item = find_id("items", "name", "Editado "+key)
                    api.post("purchasing/orders", json=dict(companyId=company,
                        supplierId=supplier, warehouseId=warehouse, lines=[dict(
                            itemId=item, name="QA", quantity="1", unitCost="50")])).raise_for_status()
                    api.post("purchasing/bills", json=dict(companyId=company,
                        supplierId=supplier, lines=[dict(
                            itemId=item, name="QA", quantity="1", unitPrice="50")])).raise_for_status()
                if not mobile and i == 9:
                    page.get_by_placeholder(placeholder).fill(key)
                    page.get_by_placeholder("Cuenta Corriente Principal").fill("Banco "+key)
                    expect(page.get_by_placeholder("Popular, Reservas…")).to_have_value("")
                    click("Crear cuenta")
                    expect(main).to_contain_text("creada correctamente")
                    click("± Registrar movimiento")
                    select = main.get_by_label("Cuenta *")
                    option = select.locator("option").filter(has_text="Banco "+key)
                    select.select_option(value=option.first.get_attribute("value"))
                    main.get_by_label("Monto *").fill("20.50")
                    click("Registrar movimiento")
                    expect(main).to_contain_text("Movimiento de tesorería registrado")
                if not mobile and i == 11:
                    digits = "000" + str(int(key, 16) % 10000000).zfill(7)
                    total = sum(sum(map(int, str(int(d)*(1+j%2)))) for j, d in enumerate(digits))
                    for hint, value in [("Juan", "Empleado"), ("Pérez", key),
                                        ("001-0000000-1", digits+str(-total % 10)),
                                        ("Contador", "Pruebas")]:
                        page.get_by_placeholder(hint).fill(value)
                    main.get_by_label("Fecha de ingreso").fill("2026-01-01")
                    main.get_by_label("Salario mensual").fill("45000")
                    click("Guardar empleado")
                    expect(main).to_contain_text("registrado.")
                if not mobile and i == 4:
                    page.get_by_placeholder(placeholder).fill(key)
                    field = page.get_by_placeholder("Café Santo Domingo 1 lb")
                    field.fill("Artículo "+key)
                    expect(page.get_by_placeholder("1000.00")).to_have_value("")
                    page.get_by_placeholder("1000.00").fill("100")
                    click("Crear artículo")
                    expect(main).to_contain_text("creado.")
                    main.get_by_placeholder("Buscar nombre, SKU").fill(key)
                    click("Editar")
                    field.fill("Editado "+key)
                    click("Guardar cambios")
                    expect(main).to_contain_text("actualizado.")
                    page.reload(wait_until="networkidle")
                    expect(main).to_contain_text("Editado "+key)
            if i in (7, 8):
                main.get_by_placeholder(re.compile("Buscar")).first.fill(key)
                expect(main.locator("tbody")).to_contain_text("Proveedor "+key)
                if not mobile and i == 7:
                    click("Aprobar")
                    expect(main).to_contain_text("Orden de compra aprobada")
            if i in (7, 8, 14, 15, 16, 17, 18):
                click("Refrescar")
                page.wait_for_load_state("networkidle")
            if i == 15 and not mobile:
                page.get_by_placeholder("SUC-02").fill(key)
                page.get_by_placeholder("Sucursal Santiago").fill("Sucursal "+key)
                click("Agregar sucursal")
                expect(main).to_contain_text("creada.")
            if i == 10 and not mobile and main.get_by_text("Inicializar catálogo RD", exact=True).is_visible():
                click("Inicializar catálogo RD")
                expect(main).to_contain_text("inicializado.")
            if i == 16:
                if not mobile:
                    main.get_by_text("Agregar usuario", exact=True).click()
                    main.get_by_label("Nombre completo").fill("Caja QA")
                    main.get_by_label("Correo de acceso").fill(cashier["email"])
                    main.get_by_label("Contraseña inicial").fill(cashier["password"])
                    main.get_by_label("Sucursal asignada").select_option(label="Sucursal "+key)
                    click("Crear usuario")
                    expect(main).to_contain_text("Usuario creado.")
                    assert page.evaluate("localStorage.getItem('rubro_session_token')") == token
                expect(main.get_by_role("row").filter(has_text=cashier["email"])).to_contain_text("Sucursal "+key)
            if i == 12:
                click("+ Nuevo rango fiscal")
                expect(main.get_by_placeholder("B0100000001")).to_have_value("")
                expect(main.get_by_placeholder("B0100000100")).to_have_value("")
                expect(main.locator('input[type="date"]').first).to_have_value("")
                click("Cerrar formulario")
                click("Serie E")
                click("Serie B")
                expect(main).to_contain_text("B02")
            if i == 13:
                period = page.get_by_placeholder("202612")
                period.fill("202613")
                expect(main).to_contain_text("Usa AAAAMM")
                expect(main.get_by_text("Descargar TXT")).to_be_hidden()
                period.fill("202611")
                with page.expect_download() as txt:
                    click("Descargar TXT")
                assert "202611" in txt.value.path().read_text()
            if i == 20:
                main.get_by_role("button", name=re.compile("Café Santo")).first.click()
                click("Limpiar")
                fit()
            assert not errors, errors
    for path, endpoint, message in [
        ("/", "sales/invoices", "Facturación sin confirmar"),
        ("/productos", "inventory/balances", "Stock sin confirmar"),
    ]:
        pattern = "**/v1/" + endpoint + "?*"
        page.route(pattern, lambda route: route.abort())
        page.goto(web + path, wait_until="networkidle")
        expect(main).to_contain_text(message)
        page.unroute(pattern)
    page.goto(web + "/ventas?tab=desconocida", wait_until="networkidle")
    expect(main).to_contain_text("Clientes")
    click("Abrir menú")
    expect(page.locator('nav:visible [aria-current="page"]')).to_have_attribute(
        "href", "/ventas?tab=customers")
    page.locator('nav:visible a[href="/cuenta"]').click()
    main.get_by_role("button", name="Cerrar sesión").click()
    expect(page.get_by_text("Iniciar sesión", exact=True).first).to_be_visible()
    assert not page.evaluate("localStorage.getItem('rubro_session_token')")
    assert not errors, errors
    login = api.post("identity/auth/login", json=cashier)
    login.raise_for_status()
    assert login.json()["role"] == "CASHIER"
    page = browser.new_page(viewport=dict(width=390, height=844))
    page.add_init_script("localStorage.setItem('rubro_session_token','"+login.json()["token"]+"')")
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("response", check_response)
    main = page.locator("main")
    page.goto(web, wait_until="networkidle")
    click("Abrir menú")
    links = page.locator("nav:visible a").evaluate_all('els => els.map(x => x.getAttribute("href"))')
    assert "/pos" in links and "/configuracion?tab=members" not in links
    page.locator('nav:visible a[href="/pos"]').click()
    expect(main).to_contain_text("Abre la caja")
    page.goto(web + "/configuracion?tab=members", wait_until="networkidle")
    expect(main).to_contain_text("no tiene acceso")
    page.goto(web + "/productos", wait_until="networkidle")
    expect(main).to_contain_text("Editado "+key)
    expect(main.get_by_text("+ Nuevo artículo", exact=True)).to_be_hidden()
    assert not errors, errors
    browser.close()
print("OK 42 destinos y cierre de sesión")
