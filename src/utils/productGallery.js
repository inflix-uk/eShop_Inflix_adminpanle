/**
 * The product gallery is stored as two lists: Gallery_Images, and Gallery_Videos
 * whose `position` is the number of pictures shown before the video. The editor
 * works on one combined list, so both can be dragged among each other.
 */

export function mergeGallery(images, videos) {
  const pictures = images || [];
  const items = [];
  for (let i = 0; i <= pictures.length; i++) {
    (videos || []).forEach((video, index) => {
      if (Math.min(video.position || 0, pictures.length) === i) {
        items.push({ kind: "video", media: video, index });
      }
    });
    if (i < pictures.length) {
      items.push({ kind: "image", media: pictures[i], index: i });
    }
  }
  return items;
}

export function splitGallery(items) {
  const Gallery_Images = [];
  const Gallery_Videos = [];
  items.forEach(({ kind, media }) => {
    if (kind === "video") {
      Gallery_Videos.push({ ...media, position: Gallery_Images.length });
    } else {
      Gallery_Images.push(media);
    }
  });
  return { Gallery_Images, Gallery_Videos };
}

export function moveItem(items, from, to) {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}
