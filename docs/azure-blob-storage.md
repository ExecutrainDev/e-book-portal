# Azure Blob Storage for uploaded files

The internal API stores newly uploaded files in Azure Blob Storage. It uses three private containers:

- `image` for uploaded images
- `video` for uploaded videos
- `documents` for books, outlines, practice files, RF attachments, invoice attachments, and quotation PDFs

Set these environment variables on the **internal API** service (not either frontend):

```env
AZURE_STORAGE_CONNECTION_STRING=<storage account connection string>
AZURE_STORAGE_IMAGE_CONTAINER=image
AZURE_STORAGE_VIDEO_CONTAINER=video
AZURE_STORAGE_DOCUMENTS_CONTAINER=documents
```

The connection string must include `AccountName` and `AccountKey`. Keep it as a Dokploy secret. The API creates a configured container on first upload with private access. Downloads are served with short-lived read-only SAS URLs; the Azure account key is never sent to the browser.

The database metadata columns are renamed to Azure-specific names by migration `202612030001-azure-blob-storage-metadata`. Existing values are preserved as-is; old Cloudinary keys are not converted into Azure keys. Existing Cloudinary objects are not copied. Re-upload any existing course content that must be available after this switch.

The API creates newly needed containers as private. For the already-created `image` and `video` containers, verify in the Azure Portal that anonymous/public access is disabled; container creation does not change an existing container's access policy.
