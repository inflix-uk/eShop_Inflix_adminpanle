import PropTypes from "prop-types";
import { MAX_VIDEO_SECONDS, VIDEO_SHAPES, videoAspectRatio } from "../../utils/productVideo";

const fieldClass =
  "w-full text-[11px] px-2 py-1 border border-gray-200 rounded focus:ring-1 focus:ring-primary focus:border-primary";
const labelClass = "text-[9px] text-gray-500 block mb-0.5";

/** Settings for one gallery video: sound, shape, place in the gallery and description. */
export default function ProductVideoSettings({ video, place, pictureCount, onChange, onPlace }) {
  return (
    <div className="flex flex-col sm:flex-row gap-3">
      <div className="w-32 flex-shrink-0">
        <video
          key={video.url}
          src={video.url}
          poster={video.posterUrl || undefined}
          controls
          muted={video.muted !== false}
          playsInline
          preload="metadata"
          className="w-full rounded bg-gray-100 object-cover"
          style={{ aspectRatio: videoAspectRatio(video) }}
        />
        <p className="text-[9px] text-gray-400 mt-1">
          {Math.round(video.duration)}s of {MAX_VIDEO_SECONDS}s
          {video.width && video.height ? ` • ${video.width} × ${video.height}` : ""}
        </p>
      </div>

      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2 content-start">
        <div>
          <label htmlFor="video-place" className={labelClass}>Place in gallery</label>
          <select
            id="video-place"
            value={place}
            onChange={(e) => onPlace(Number(e.target.value))}
            className={fieldClass}
          >
            {Array.from({ length: pictureCount + 1 }, (_, count) => (
              <option key={count} value={count}>
                {count === 0
                  ? "At the start"
                  : count === pictureCount
                  ? `At the end (after picture ${count})`
                  : `After picture ${count}`}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="video-shape" className={labelClass}>Orientation</label>
          <select
            id="video-shape"
            value={video.orientation || "original"}
            onChange={(e) => onChange({ orientation: e.target.value })}
            className={fieldClass}
          >
            {VIDEO_SHAPES.map((shape) => (
              <option key={shape.value} value={shape.value}>{shape.label}</option>
            ))}
          </select>
          <p className="text-[9px] text-gray-400 mt-0.5">
            A different shape crops the edges, as in the preview.
          </p>
        </div>
        <label className="flex items-start gap-2 text-[11px] text-gray-700 cursor-pointer">
          <input
            type="checkbox"
            checked={video.muted !== false}
            onChange={(e) => onChange({ muted: e.target.checked })}
            className="mt-0.5 rounded border-gray-300 text-primary focus:ring-primary"
          />
          <span>
            Mute video
            <span className="block text-[9px] text-gray-400">
              {video.muted !== false
                ? "Customers never hear sound."
                : "Starts silent (browsers require it); customers get a sound button."}
            </span>
          </span>
        </label>
        <div>
          <label htmlFor="video-description" className={labelClass}>Description</label>
          <input
            id="video-description"
            type="text"
            value={video.altText || ""}
            onChange={(e) => onChange({ altText: e.target.value })}
            placeholder="What the video shows"
            className={fieldClass}
          />
        </div>
      </div>
    </div>
  );
}

ProductVideoSettings.propTypes = {
  video: PropTypes.object.isRequired,
  place: PropTypes.number.isRequired,
  pictureCount: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
  onPlace: PropTypes.func.isRequired,
};
