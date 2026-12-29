import { SetMetadata } from '@nestjs/common';
import type { Permission } from '@rubro/core-domain';

export const REQUIRED_PERMISSION_KEY = 'rubro_required_permission';

export const RequirePermission = (permission: Permission) =>
  SetMetadata(REQUIRED_PERMISSION_KEY, permission);
