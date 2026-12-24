import PropTypes from "prop-types";
import { useState, useRef } from "react";
import { toast } from "react-toastify";
import { FaUpload, FaFolder, FaVideo } from "react-icons/fa";
import ProductApi from "../../pages/adminpages/productsNew/api/productApi";
import MediaLibraryPicker from "../../pages/adminpages/media/components/media/MediaLibraryPicker";
import { uploadFileSpaces } from "../../pages/adminpages/media/service/mediaService";
import { mergeGallery, moveItem, splitGallery } from "../../utils/productGallery";
import {
  MAX_PRODUCT_VIDEOS,
  MAX_VIDEO_MB,
  MAX_VIDEO_SECONDS,
  inspectVideoFile,
  inspectVideoUrl,
} from "../../utils/productVideo";
import ProductVideoSettings from "./ProductVideoSettings";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;
const productApi = new ProductApi();

function mediaUrlToImageObject(url) {
  const filename = String(url).split("/").pop()?.split("?")[0] || "media-image";
  return {
    filename,
    path: null,
    url: String(url),
    altText: "",
    description: "",
  };
}

async function uploadToLibrary(directory, file) {
  const result = await uploadFileSpaces(BACKEND_URL, directory, file);
  const url = result.data?.data?.uploadedFiles?.[0]?.url;
  if (!result.success || !url) throw new Error(result.error || "The video could not be uploaded");
  return url;
}

export default function ProductImages({
  product,
  setProduct,
  ProductThumbnailImage,
  setProductThumbnailImage,
  handleProductThumbnailImage,
  handleProductGalleryImages,
  setProductGalleryImages,
}) {
  const [deletingIndex, setDeletingIndex] = useState(null);
  const [deletingThumbnail, setDeletingThumbnail] = useState(false);
  const [expandedGalleryIndex, setExpandedGalleryIndex] = useState(null);
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [dragOverIndex, setDragOverIndex] = useState(null);
  /** Shown while a video is checked and uploaded; null when idle. */
  const [videoStatus, setVideoStatus] = useState(null);
  /** null | 'thumbnail' | 'gallery' | 'video' */
  const [mediaPickerTarget, setMediaPickerTarget] = useState(null);
  const dragCounter = useRef(0);
  const thumbnailInputRef = useRef(null);
  const galleryInputRef = useRef(null);
  const galleryAddMoreInputRef = useRef(null);
  const videoInputRef = useRef(null);

  // Pictures and videos in the order customers see them. Dragging and the open
  // details panel use places in this list, not in Gallery_Images.
  const galleryItems = mergeGallery(product.Gallery_Images, product.Gallery_Videos);

  const saveGalleryItems = (items) => {
    const gallery = splitGallery(items);
    setProductGalleryImages(gallery.Gallery_Images);
    setProduct((prev) => ({ ...prev, ...gallery }));
  };

  const handleThumbnailMetaChange = (field, value) => {
    setProduct({
      ...product,
      thumbnail_image: {
        ...product.thumbnail_image,
        [field]: value
      }
    });
  };

  const handleGalleryMetaChange = (index, field, value) => {
    const updatedImages = [...product.Gallery_Images];
    updatedImages[index] = {
      ...updatedImages[index],
      [field]: value
    };
    setProduct({ ...product, Gallery_Images: updatedImages });
  };

  const handleDeleteThumbnail = async () => {
    if (!product._id) {
      setProductThumbnailImage(null);
      setProduct({ ...product, thumbnail_image: null });
      return;
    }

    setDeletingThumbnail(true);
    try {
      const response = await productApi.deleteProductImage(product._id, 'thumbnail');
      if (response.data.status === 200) {
        setProductThumbnailImage(null);
        setProduct({ ...product, thumbnail_image: null });
        toast.success('Thumbnail deleted successfully');
      } else {
        toast.error(response.data.message || 'Failed to delete thumbnail');
      }
    } catch (error) {
      console.error('Error deleting thumbnail:', error);
      toast.error('Failed to delete thumbnail');
    } finally {
      setDeletingThumbnail(false);
    }
  };

  const handleDeleteGalleryImage = async (index, image) => {
    const withoutImage = galleryItems.filter(
      (item) => !(item.kind === "image" && item.index === index)
    );
    // A picture not saved yet is unknown to the backend, which deletes by place.
    if (!product._id || image instanceof File) {
      saveGalleryItems(withoutImage);
      setExpandedGalleryIndex(null);
      return;
    }

    setDeletingIndex(index);
    try {
      const response = await productApi.deleteProductImage(
        product._id,
        'gallery',
        index,
        image.path || image.url
      );
      if (response.data.status === 200) {
        saveGalleryItems(withoutImage);
        toast.success('Image deleted successfully');
        setExpandedGalleryIndex(null);
      } else {
        toast.error(response.data.message || 'Failed to delete image');
      }
    } catch (error) {
      console.error('Error deleting gallery image:', error);
      toast.error('Failed to delete image');
    } finally {
      setDeletingIndex(null);
    }
  };

  const addVideo = (video) => {
    setProduct((prev) => ({
      ...prev,
      Gallery_Videos: [
        ...(prev.Gallery_Videos || []),
        // After the main picture, which stays the first thing customers see.
        { position: 1, muted: true, orientation: "original", altText: "", ...video },
      ],
    }));
    toast.success("Video added. Drag it into place, then press Update.");
  };

  const handleVideoFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      setVideoStatus("Checking video...");
      const { poster, ...info } = await inspectVideoFile(file);
      setVideoStatus("Uploading video...");
      const url = await uploadToLibrary("videos/product", file);
      // The still only makes the video appear sooner, so go on without it.
      const posterUrl = poster
        ? await uploadToLibrary(
            "product-video-posters",
            new File([poster], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" })
          ).catch(() => null)
        : null;
      addVideo({ filename: file.name, url, posterUrl, ...info });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setVideoStatus(null);
    }
  };

  const handleVideoFromLibrary = async (url) => {
    try {
      setVideoStatus("Checking video...");
      const info = await inspectVideoUrl(url);
      addVideo({ filename: mediaUrlToImageObject(url).filename, url, posterUrl: null, ...info });
    } catch (error) {
      toast.error(error.message);
    } finally {
      setVideoStatus(null);
    }
  };

  const handleVideoChange = (index, changes) => {
    setProduct((prev) => ({
      ...prev,
      Gallery_Videos: prev.Gallery_Videos.map((video, i) =>
        i === index ? { ...video, ...changes } : video
      ),
    }));
  };

  const handleRemoveVideo = (place) => {
    saveGalleryItems(galleryItems.filter((_, i) => i !== place));
    setExpandedGalleryIndex(null);
    toast.info("Video removed. Press Update to save.");
  };

  /** Move a video so that `pictures` pictures come before it. */
  const handlePlaceVideo = (place, pictures) => {
    const moved = galleryItems[place];
    const rest = galleryItems.filter((_, i) => i !== place);
    let target = 0;
    for (let seen = 0; target < rest.length && seen < pictures; target++) {
      if (rest[target].kind === "image") seen++;
    }
    rest.splice(target, 0, moved);
    saveGalleryItems(rest);
    setExpandedGalleryIndex(target);
  };

  // Drag and Drop handlers
  const handleDragStart = (e, index) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
    // Add a slight delay to allow the drag image to be captured
    setTimeout(() => {
      e.target.style.opacity = '0.5';
    }, 0);
  };

  const handleDragEnd = (e) => {
    e.target.style.opacity = '1';
    setDraggedIndex(null);
    setDragOverIndex(null);
    dragCounter.current = 0;
  };

  const handleDragEnter = (e, index) => {
    e.preventDefault();
    dragCounter.current++;
    if (index !== draggedIndex) {
      setDragOverIndex(index);
    }
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    dragCounter.current--;
    if (dragCounter.current === 0) {
      setDragOverIndex(null);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e, dropIndex) => {
    e.preventDefault();
    dragCounter.current = 0;
    
    if (draggedIndex === null || draggedIndex === dropIndex) {
      setDraggedIndex(null);
      setDragOverIndex(null);
      return;
    }

    saveGalleryItems(moveItem(galleryItems, draggedIndex, dropIndex));

    // Update expanded index if needed
    if (expandedGalleryIndex !== null) {
      if (expandedGalleryIndex === draggedIndex) {
        setExpandedGalleryIndex(dropIndex);
      } else if (draggedIndex < expandedGalleryIndex && dropIndex >= expandedGalleryIndex) {
        setExpandedGalleryIndex(expandedGalleryIndex - 1);
      } else if (draggedIndex > expandedGalleryIndex && dropIndex <= expandedGalleryIndex) {
        setExpandedGalleryIndex(expandedGalleryIndex + 1);
      }
    }

    setDraggedIndex(null);
    setDragOverIndex(null);
    toast.success('Gallery order updated');
  };

  const getImageSrc = (image) => {
    if (image.url) return image.url;
    if (image.path) return `${BACKEND_URL}${image.path}`;
    if (image instanceof File) return URL.createObjectURL(image);
    return '';
  };

  const handleMediaLibrarySelect = (url) => {
    if (!url) {
      setMediaPickerTarget(null);
      return;
    }

    if (mediaPickerTarget === "thumbnail") {
      const imageObj = mediaUrlToImageObject(url);
      setProductThumbnailImage(url);
      setProduct({
        ...product,
        thumbnail_image: {
          ...(product.thumbnail_image && !(product.thumbnail_image instanceof File)
            ? product.thumbnail_image
            : {}),
          ...imageObj,
        },
      });
      toast.success("Thumbnail selected from Media Library");
    } else if (mediaPickerTarget === "gallery") {
      const imageObj = mediaUrlToImageObject(url);
      const existingImages = product.Gallery_Images || [];
      const updatedGalleryImages = [...existingImages, imageObj];
      setProductGalleryImages(updatedGalleryImages);
      setProduct({
        ...product,
        Gallery_Images: updatedGalleryImages,
      });
      toast.success("Gallery image selected from Media Library");
    }

    if (mediaPickerTarget === "video") handleVideoFromLibrary(url);

    setMediaPickerTarget(null);
  };

  const hasThumbnail = ProductThumbnailImage || product?.thumbnail_image?.path || product?.thumbnail_image?.url;
  const galleryCount = product.Gallery_Images?.length || 0;
  const videoCount = product.Gallery_Videos?.length || 0;
  const expandedItem = expandedGalleryIndex === null ? null : galleryItems[expandedGalleryIndex];

  return (
    <div className="ring-1 ring-gray-200 rounded-lg bg-white">
      {/* Header */}
      <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
        <h2 className="font-semibold text-gray-800 text-sm">Product Images & Videos</h2>
        <div className="flex gap-2">
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${hasThumbnail ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
            Thumb {hasThumbnail ? '✓' : '○'}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${galleryCount > 0 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
            Gallery: {galleryCount}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${videoCount > 0 ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'}`}>
            Videos: {videoCount}
          </span>
        </div>
      </div>

      {/* Content */}
      <div className="p-3 space-y-4">
        {/* Thumbnail Section */}
        <div className="flex gap-3 items-start">
          <div className="flex-shrink-0">
            <p className="text-[10px] text-gray-500 mb-1.5">Thumbnail</p>
            <div className={`w-20 h-20 rounded-lg border-2 border-dashed flex items-center justify-center ${hasThumbnail ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-gray-50'}`}>
              {hasThumbnail ? (
                <div className="relative group w-full h-full">
                  <img
                    src={
                      ProductThumbnailImage
                        ? ProductThumbnailImage
                        : product?.thumbnail_image?.url
                        ? product.thumbnail_image.url
                        : `${BACKEND_URL}${product?.thumbnail_image.path}`
                    }
                    alt={product?.thumbnail_image?.altText || "Thumbnail"}
                    className="w-full h-full object-cover rounded-md"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-md flex items-center justify-center">
                    <button
                      type="button"
                      onClick={handleDeleteThumbnail}
                      disabled={deletingThumbnail}
                      className="text-white text-[9px] bg-red-500 px-1.5 py-0.5 rounded hover:bg-red-600 disabled:opacity-50"
                    >{deletingThumbnail ? '...' : 'Remove'}</button>
                  </div>
                </div>
              ) : (
                <svg className="w-6 h-6 text-gray-300" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" d="M1.5 6a2.25 2.25 0 012.25-2.25h16.5A2.25 2.25 0 0122.5 6v12a2.25 2.25 0 01-2.25 2.25H3.75A2.25 2.25 0 011.5 18V6zM3 16.06V18c0 .414.336.75.75.75h16.5A.75.75 0 0021 18v-1.94l-2.69-2.689a1.5 1.5 0 00-2.12 0l-.88.879.97.97a.75.75 0 11-1.06 1.06l-5.16-5.159a1.5 1.5 0 00-2.12 0L3 16.061zm10.125-7.81a1.125 1.125 0 112.25 0 1.125 1.125 0 01-2.25 0z" clipRule="evenodd" />
                </svg>
              )}
            </div>
            <div className="mt-1.5 flex flex-col gap-1">
              <input
                ref={thumbnailInputRef}
                type="file"
                className="sr-only"
                accept="image/*"
                onChange={handleProductThumbnailImage}
              />
              <button
                type="button"
                onClick={() => thumbnailInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1 text-[9px] text-primary font-medium hover:underline"
              >
                <FaUpload size={9} />
                {hasThumbnail ? "Upload from PC" : "Upload from PC"}
              </button>
              <button
                type="button"
                onClick={() => setMediaPickerTarget("thumbnail")}
                className="inline-flex items-center justify-center gap-1 text-[9px] font-medium text-white bg-primary rounded px-1.5 py-0.5 hover:opacity-90"
              >
                <FaFolder size={9} />
                Media Library
              </button>
            </div>
          </div>
          
          {/* Thumbnail Alt Text & Description */}
          {hasThumbnail && (
            <div className="flex-1 space-y-1.5">
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">Alt Text</label>
                <input
                  type="text"
                  value={product?.thumbnail_image?.altText || ''}
                  onChange={(e) => handleThumbnailMetaChange('altText', e.target.value)}
                  placeholder="Image alt text for SEO"
                  className="w-full text-[11px] px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-primary focus:border-primary"
                />
              </div>
              <div>
                <label className="text-[9px] text-gray-500 block mb-0.5">Description</label>
                <input
                  type="text"
                  value={product?.thumbnail_image?.description || ''}
                  onChange={(e) => handleThumbnailMetaChange('description', e.target.value)}
                  placeholder="Brief image description"
                  className="w-full text-[11px] px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-primary focus:border-primary"
                />
              </div>
            </div>
          )}
        </div>

        {/* Divider */}
        <div className="border-t border-gray-100"></div>

        {/* Gallery Section */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <p className="text-[10px] text-gray-500">Gallery Images & Videos</p>
            {galleryItems.length > 1 && (
              <p className="text-[9px] text-blue-500 flex items-center gap-1">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" />
                </svg>
                Drag to reorder
              </p>
            )}
          </div>
          <div className={`min-h-[80px] rounded-lg border-2 border-dashed p-2 ${galleryItems.length > 0 ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-gray-50'}`}>
            {galleryItems.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {galleryItems.map(({ kind, media, index: mediaIndex }, index) => (
                    <div 
                      key={`gallery-${index}-${media.url || media.filename || media.name || ''}`}
                      draggable
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragEnd={handleDragEnd}
                      onDragEnter={(e) => handleDragEnter(e, index)}
                      onDragLeave={handleDragLeave}
                      onDragOver={handleDragOver}
                      onDrop={(e) => handleDrop(e, index)}
                      className={`relative group cursor-grab active:cursor-grabbing transition-all duration-200
                        ${expandedGalleryIndex === index ? 'ring-2 ring-primary rounded-md' : ''}
                        ${draggedIndex === index ? 'opacity-50 scale-95' : ''}
                        ${dragOverIndex === index && draggedIndex !== index ? 'ring-2 ring-blue-400 ring-offset-2 scale-105' : ''}
                      `}
                      onClick={() => setExpandedGalleryIndex(expandedGalleryIndex === index ? null : index)}
                    >
                      {/* Position Badge */}
                      <div className="absolute -top-1 -left-1 bg-gray-700 text-white text-[8px] w-4 h-4 rounded-full flex items-center justify-center z-10 font-medium">
                        {index + 1}
                      </div>
                      {kind === "video" ? (
                        <>
                          <video
                            src={media.posterUrl ? undefined : `${media.url}#t=0.1`}
                            poster={media.posterUrl || undefined}
                            muted
                            playsInline
                            preload="metadata"
                            className="w-16 h-16 object-cover rounded-md border border-gray-200 bg-gray-100 shadow-sm pointer-events-none"
                          />
                          <span className="absolute bottom-0.5 left-0.5 flex items-center gap-0.5 rounded bg-black/70 px-1 text-[8px] text-white pointer-events-none">
                            <FaVideo size={8} /> {Math.round(media.duration)}s
                          </span>
                        </>
                      ) : (
                        <img
                          src={getImageSrc(media)}
                          alt={media.altText || `Gallery image ${mediaIndex + 1}`}
                          className="w-16 h-16 object-cover rounded-md border border-gray-200 shadow-sm pointer-events-none"
                          draggable={false}
                        />
                      )}
                      <button
                        type="button"
                        className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 text-[9px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity disabled:opacity-50 z-10"
                        aria-label={kind === "video" ? "Remove video" : "Remove picture"}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (kind === "video") handleRemoveVideo(index);
                          else handleDeleteGalleryImage(mediaIndex, media);
                        }}
                        disabled={kind === "image" && deletingIndex === mediaIndex}
                      >{kind === "image" && deletingIndex === mediaIndex ? (
                        <svg className="animate-spin h-2 w-2" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"/>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"/>
                        </svg>
                      ) : '×'}</button>
                      {/* Indicator if has alt/description */}
                      {(media.altText || media.description) && (
                        <div className="absolute bottom-0.5 right-0.5 bg-green-500 rounded-full w-2 h-2 z-10" title="Has SEO data"></div>
                      )}
                      {/* Drag handle indicator on hover */}
                      <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity rounded-md flex items-center justify-center pointer-events-none">
                        <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 8h16M4 16h16" />
                        </svg>
                      </div>
                    </div>
                  ))}
                  {/* Add More — PC or Media Library */}
                  <div className="w-16 h-16 flex flex-col items-center justify-center gap-0.5 border-2 border-dashed border-gray-300 rounded-md">
                    <input
                      ref={galleryAddMoreInputRef}
                      type="file"
                      className="sr-only"
                      multiple
                      accept="image/*"
                      onChange={handleProductGalleryImages}
                    />
                    <button
                      type="button"
                      onClick={() => galleryAddMoreInputRef.current?.click()}
                      className="text-[7px] text-primary font-medium hover:underline leading-tight"
                      title="Upload from PC"
                    >
                      <FaUpload className="mx-auto mb-0.5" size={10} />
                      PC
                    </button>
                    <button
                      type="button"
                      onClick={() => setMediaPickerTarget("gallery")}
                      className="text-[7px] text-white bg-primary rounded px-1 py-0.5 font-medium hover:opacity-90 leading-tight"
                      title="Media Library"
                    >
                      <FaFolder className="mx-auto mb-0.5" size={10} />
                      Library
                    </button>
                  </div>
                </div>

                {/* Expanded Gallery Image Meta Fields */}
                {expandedItem && (
                  <div className="mt-2 p-2 bg-white rounded border border-gray-200">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-medium text-gray-700">
                        {expandedItem.kind === "video" ? "Video" : "Image"} {expandedItem.index + 1} Details
                      </span>
                      <button 
                        type="button"
                        onClick={() => setExpandedGalleryIndex(null)}
                        className="text-gray-400 hover:text-gray-600 text-xs"
                      >✕</button>
                    </div>
                    {expandedItem.kind === "video" ? (
                      <ProductVideoSettings
                        video={expandedItem.media}
                        place={splitGallery(galleryItems.slice(0, expandedGalleryIndex)).Gallery_Images.length}
                        pictureCount={galleryCount}
                        onChange={(changes) => handleVideoChange(expandedItem.index, changes)}
                        onPlace={(pictures) => handlePlaceVideo(expandedGalleryIndex, pictures)}
                      />
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-[9px] text-gray-500 block mb-0.5">Alt Text</label>
                          <input
                            type="text"
                            value={expandedItem.media.altText || ''}
                            onChange={(e) => handleGalleryMetaChange(expandedItem.index, 'altText', e.target.value)}
                            placeholder="Alt text for SEO"
                            className="w-full text-[11px] px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-primary focus:border-primary"
                          />
                        </div>
                        <div>
                          <label className="text-[9px] text-gray-500 block mb-0.5">Description</label>
                          <input
                            type="text"
                            value={expandedItem.media.description || ''}
                            onChange={(e) => handleGalleryMetaChange(expandedItem.index, 'description', e.target.value)}
                            placeholder="Image description"
                            className="w-full text-[11px] px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-primary focus:border-primary"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center py-4 rounded-md">
                <svg className="w-8 h-8 text-gray-300 mb-2" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" d="M1.5 6a2.25 2.25 0 012.25-2.25h16.5A2.25 2.25 0 0122.5 6v12a2.25 2.25 0 01-2.25 2.25H3.75A2.25 2.25 0 011.5 18V6zM3 16.06V18c0 .414.336.75.75.75h16.5A.75.75 0 0021 18v-1.94l-2.69-2.689a1.5 1.5 0 00-2.12 0l-.88.879.97.97a.75.75 0 11-1.06 1.06l-5.16-5.159a1.5 1.5 0 00-2.12 0L3 16.061zm10.125-7.81a1.125 1.125 0 112.25 0 1.125 1.125 0 01-2.25 0z" clipRule="evenodd" />
                </svg>
                <span className="text-[11px] text-gray-700 font-medium mb-2">Add Gallery Images</span>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <input
                    ref={galleryInputRef}
                    type="file"
                    className="sr-only"
                    multiple
                    accept="image/*"
                    onChange={handleProductGalleryImages}
                  />
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-[10px] font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <FaUpload size={10} />
                    Upload from PC
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaPickerTarget("gallery")}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[10px] font-medium text-white hover:opacity-90"
                  >
                    <FaFolder size={10} />
                    Media Library
                  </button>
                </div>
                <span className="text-[9px] text-gray-400 mt-2">Select multiple from PC, or one at a time from library</span>
              </div>
            )}
          </div>
          <p className="text-[9px] text-gray-400 mt-1">PC upload or Media Library • Click a picture or video to edit details • Drag to reorder</p>

          {/* Add a video */}
          <div className="mt-2 rounded-lg border border-gray-200 p-2 flex flex-wrap items-center gap-x-3 gap-y-2">
            <input
              ref={videoInputRef}
              type="file"
              className="sr-only"
              accept="video/mp4,video/webm,video/quicktime"
              aria-label="Choose a product video"
              onChange={handleVideoFile}
            />
            <button
              type="button"
              onClick={() => videoInputRef.current?.click()}
              disabled={videoStatus !== null || videoCount >= MAX_PRODUCT_VIDEOS}
              className="inline-flex items-center gap-1 rounded-md border border-gray-300 bg-white px-2.5 py-1 text-[10px] font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              <FaVideo size={10} />
              {videoStatus || "Upload video"}
            </button>
            <button
              type="button"
              onClick={() => setMediaPickerTarget("video")}
              disabled={videoStatus !== null || videoCount >= MAX_PRODUCT_VIDEOS}
              className="inline-flex items-center gap-1 rounded-md bg-primary px-2.5 py-1 text-[10px] font-medium text-white hover:opacity-90 disabled:opacity-50"
            >
              <FaFolder size={10} />
              Video from library
            </button>
            <p className="text-[10px] text-gray-500 basis-full sm:basis-0 sm:flex-1 sm:min-w-[220px]">
              Best size: <strong>1080 × 1440 portrait (3:4)</strong>, MP4, 10 to 15 seconds, under 10MB.
              Limits: {MAX_VIDEO_SECONDS} seconds and {MAX_VIDEO_MB}MB.
            </p>
          </div>
        </div>
      </div>

      <MediaLibraryPicker
        isOpen={mediaPickerTarget !== null}
        onClose={() => setMediaPickerTarget(null)}
        onSelect={handleMediaLibrarySelect}
        mediaType={mediaPickerTarget === "video" ? "videos" : "images"}
      />
    </div>
  );
}

ProductImages.propTypes = {
  product: PropTypes.object.isRequired,
  setProduct: PropTypes.func.isRequired,
  ProductThumbnailImage: PropTypes.string,
  setProductThumbnailImage: PropTypes.func.isRequired,
  handleProductThumbnailImage: PropTypes.func.isRequired,
  handleProductGalleryImages: PropTypes.func.isRequired,
  setProductGalleryImages: PropTypes.func.isRequired,
};
