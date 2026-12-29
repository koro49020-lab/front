// Background / asset media on Cloudinary (no app code, no axios: overlay
// pages import this).
//
// A video is compressed in the browser before upload (videoCompress.ts) and
// played exactly as stored: no delivery transform, so no second lossy pass,
// no Cloudinary processing wait, and OBS never calls our server for it.

export const isVideoUrl = (url: string) => /\/video\/upload\//.test(url);

const withExt = (url: string, ext: string) => url.replace(/\.[A-Za-z0-9]{2,5}$/, '') + ext;

/** A still of the first frame (tile thumbnails only); PNG for a WebM, which may be transparent. */
export const videoPosterUrl = (url: string) =>
  withExt(url.replace(/(\/video\/upload\/)/, '$1so_0,c_limit,w_640,h_360,q_auto/'), /\.webm$/i.test(url) ? '.png' : '.jpg');
