import { Global, Module } from "@nestjs/common";
import { DocumentStorageService } from "./storage/document-storage.service";
import { TenantService } from "./tenant/tenant.service";

@Global()
@Module({
  providers: [TenantService, DocumentStorageService],
  exports: [TenantService, DocumentStorageService]
})
export class SharedModule {}
