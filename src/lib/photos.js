import { run, supabase, SUPABASE_URL } from './supabase.js';

const BUCKET = 'review-photos';
export const photoUrl = name => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${name}`;

// Redrawing the photo makes it small and drops its hidden data (location, phone model).
async function shrink(file, max = 1280) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('photo'))), 'image/jpeg', 0.82));
}

export async function uploadPhoto(file) {
  const blob = await shrink(file);
  const name = `${crypto.randomUUID()}.jpg`;    // random, so it can't point back to who posted it
  const { error } = await supabase.storage.from(BUCKET).upload(name, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return name;
}

export const removePhoto = name => supabase.storage.from(BUCKET).remove([name]).then(() => {}, () => {});

// Every photo this account has uploaded, including any added to a review that was never posted.
export async function removeAllMyPhotos() {
  const bucket = supabase.storage.from(BUCKET);
  for (;;) {
    const files = await run(bucket.list('', { limit: 100 }));     // the rules only list your own
    if (!files.length) return;
    const gone = await run(bucket.remove(files.map(f => f.name)));
    if (!gone.length) throw new Error('photos');                  // never go round for ever
  }
}
