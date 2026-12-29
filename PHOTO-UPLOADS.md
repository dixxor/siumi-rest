# Photo uploads

The room and gallery editors support drag-and-drop or **Choose photo** for JPEG, PNG and WebP files up to 5 MB. Uploads go to Supabase Storage. Saving the entry stores the photo URL with its database record.

## Supabase project

Create a Storage bucket named `hotel-photos` for public hotel images. Public buckets allow visitors to view image URLs.

The API reads these deployment settings

- `SUPABASE_URL` — the project URL
- `SUPABASE_STORAGE_KEY` — server-side Supabase secret key
- `SUPABASE_PHOTO_BUCKET` — optional bucket name, defaults to `hotel-photos`

Keep the storage key on the server. Never put it in frontend variables or commit it to Git.

Deploy the updated project after supplying the settings. Existing R2 objects are not automatically copied to Supabase. Re-upload any photos already stored in R2 and update their entries.

## Local development

With Supabase settings supplied, the API uploads to the same bucket. Without settings, the local Node API stores uploads under its working directory in `public/photos/uploads`.
