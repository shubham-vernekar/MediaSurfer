import { React } from "react";
import "../../../static/css/debrid/DebridExternalVideoCard.css";
import { secondsToTimestamp, getSize, getCreatedDate } from '../utils'

const getRelativeTime = (dateStr) => {
  const then = new Date(dateStr);
  const diffMs = Date.now() - then.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) {
    return "Just now";
  } else if (diffMins < 60) {
    return `${diffMins} min${diffMins === 1 ? "" : "s"} ago`;
  } else if (diffHrs < 24) {
    return `${diffHrs} hr${diffHrs === 1 ? "" : "s"} ago`;
  } else if (diffDays < 7) {
    return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
  } else {
    return getCreatedDate(dateStr);
  }
};

const formatWatchTime = (totalSeconds) => {
  const seconds = Math.floor(totalSeconds);
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);

  if (hrs > 0) {
    return `${hrs} hr${hrs === 1 ? "" : "s"} ${mins} min${mins === 1 ? "" : "s"}`;
  } else if (mins > 0) {
    return `${mins} min${mins === 1 ? "" : "s"}`;
  } else {
    return `${seconds} s`;
  }
};

const DebridExternalVideoCard = (props) => {

  const handleOpen = () => {
    const params = new URLSearchParams();
    if (props.url) params.set('url', props.url);
    if (props.subtitleURL) params.set('subs', props.subtitleURL);
    if (props.title) params.set('title', props.title);
    if (props.callBackID) params.set('cid', props.callBackID);
    window.open('/debrid/player?' + params.toString(), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className={`ext-video-row animate-background ${props.expired ? "ext-video-row-expired" : ""} ${props.favorite ? "ext-video-row-favorite" : ""}`}>
      <div className="ext-video-row-main" onClick={handleOpen}>
        <div className="ext-video-row-title-line">
          {props.favorite && (
            <svg width="13" height="13" fill="currentColor" className="ext-video-favorite-icon" viewBox="0 0 16 16">
              <path d="M8.931.586 7 3l1.5 4-2 3L8 15C22.534 5.396 13.757-2.21 8.931.586ZM7.358.77 5.5 3 7 7l-1.5 3 1.815 4.537C-6.533 4.96 2.685-2.467 7.358.77Z"/>
            </svg>
          )}
          <span className="ext-video-title">{props.title}</span>
          {props.specialTag && (
            <span className={`ext-video-special-tag ext-tag-${props.specialTag.toLowerCase()}`}>{props.specialTag}</span>
          )}
          {props.expired && (
            <span className="ext-video-special-tag ext-tag-expired">EXPIRED</span>
          )}
        </div>
        {props.description && (
          <div className="ext-video-description">{props.description}</div>
        )}
        {props.progress > 0 && props.duration > 0 && (
          <div className="ext-video-progress-track">
            <div
              className="ext-video-progress-fill"
              style={{ width: `${Math.min(100, Math.max(0, (props.progress / props.duration) * 100))}%` }}
            />
          </div>
        )}
      </div>

      <div className="ext-video-row-meta">
        {props.badge && <div className="ext-video-badge">{props.badge}</div>}

        {props.duration > 0 && (
          <div className="ext-video-meta-item">
            <svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16">
              <path d="M9 5a.5.5 0 0 0-1 0v3H6a.5.5 0 0 0 0 1h2.5a.5.5 0 0 0 .5-.5V5z"/>
              <path d="M4 1.667v.383A2.5 2.5 0 0 0 2 4.5v7a2.5 2.5 0 0 0 2 2.45v.383C4 15.253 4.746 16 5.667 16h4.666c.92 0 1.667-.746 1.667-1.667v-.383a2.5 2.5 0 0 0 2-2.45V8h.5a.5.5 0 0 0 .5-.5v-2a.5.5 0 0 0-.5-.5H14v-.5a2.5 2.5 0 0 0-2-2.45v-.383C12 .747 11.254 0 10.333 0H5.667C4.747 0 4 .746 4 1.667zM4.5 3h7A1.5 1.5 0 0 1 13 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 11.5v-7A1.5 1.5 0 0 1 4.5 3z"/>
            </svg>
            {secondsToTimestamp(props.duration)}
          </div>
        )}

        {props.size > 0 && (
          <div className="ext-video-meta-item">
            <svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16">
              <path d="M12.5 0H5.914a1.5 1.5 0 0 0-1.06.44L2.439 2.853A1.5 1.5 0 0 0 2 3.914V14.5A1.5 1.5 0 0 0 3.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 12.5 0Zm-7 2.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2 0a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2.75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 1.5 0Zm1.25-.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Z"/>
            </svg>
            {getSize(props.size)}
          </div>
        )}

        <div className="ext-video-meta-item">
          <svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16">
            <path d="M8 3.5c-3.02 0-5.5 2.24-6.5 4.5 1 2.26 3.48 4.5 6.5 4.5s5.5-2.24 6.5-4.5C13.5 5.74 11.02 3.5 8 3.5Zm0 7.5A3 3 0 1 1 8 5a3 3 0 0 1 0 6Z"/>
          </svg>
          {props.views || 0}
        </div>

        {props.watchTime > 0 && (
          <div className="ext-video-meta-item ext-video-watchtime" title="Total watch time">
            <svg width="13" height="13" fill="currentColor" viewBox="0 0 16 16">
              <path d="M16 8s-3-5.5-8-5.5S0 8 0 8s3 5.5 8 5.5S16 8 16 8ZM1.173 8a13.134 13.134 0 0 1 1.66-2.043C4.12 4.668 5.88 3.5 8 3.5c2.12 0 3.879 1.168 5.168 2.457A13.134 13.134 0 0 1 14.828 8c-.058.087-.122.183-.195.288-.335.48-.83 1.12-1.465 1.755C11.879 11.332 10.119 12.5 8 12.5c-2.12 0-3.879-1.168-5.168-2.457A13.134 13.134 0 0 1 1.172 8Z"/>
              <path d="M8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM4.5 8a3.5 3.5 0 1 1 7 0 3.5 3.5 0 0 1-7 0Z"/>
            </svg>
            {formatWatchTime(props.watchTime)}
          </div>
        )}

        {props.subtitleBadge && (
          <div className="ext-video-meta-item ext-video-subtitle-badge" title="Subtitles available">CC</div>
        )}

        {props.extention && (
          <div className="ext-video-meta-item ext-video-extension">{props.extention.toUpperCase()}</div>
        )}

        <div className="ext-video-added">
          {props.lastViewed ? getRelativeTime(props.lastViewed) : "Never viewed"}
        </div>
      </div>
    </div>
  );
};

export default DebridExternalVideoCard;