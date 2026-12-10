import { createClient } from "@supabase/supabase-js";

const DEFAULT_BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? "uploads";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !supabaseServiceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(supabaseUrl, supabaseServiceKey);
}

export async function getPresignedUploadUrl(
  fileName: string,
  _contentType: string,
  folder = "general"
) {
  const supabase = getSupabaseAdmin();
  const timestamp = Date.now();
  const cleanFileName = fileName.replace(/[^a-zA-Z0-9.\-_]/g, "_");
  const cleanFolder = folder.replace(/[^a-zA-Z0-9/_-]/g, "");
  const storagePath = `${cleanFolder}/${timestamp}-${cleanFileName}`;

  const { data, error } = await supabase.storage
    .from(DEFAULT_BUCKET)
    .createSignedUploadUrl(storagePath);

  if (error || !data) {
    throw new Error("Failed to generate secure upload URL");
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(DEFAULT_BUCKET).getPublicUrl(storagePath);

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
    publicUrl,
  };
}

export async function getSignedDownloadUrl(storagePath: string, expiresInSeconds = 3600) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.storage
    .from(DEFAULT_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error || !data) {
    throw new Error("Failed to generate file download URL");
  }
  return data.signedUrl;
}
