import ResponsivePlayer from "../video_player/ResponsivePlayer";
import Spinner from "../utils/Spinner";
import DebridCard from "../debrid/DebridCard";
import useLocalFileDrop from "../file_drop/useLocalFileDrop";
import DragDropOverlay from "../file_drop/DragDropOverlay";
import DebridAddURLBox from "../debrid/DebridAddURLBox"; 
import { useSearchParams, useNavigate } from "react-router-dom";
import { React, useEffect, useState, useRef } from "react";
import "../../../static/css/pages/DebridPlayerPage.css";
import "../../../static/css/pages/VideoPlayerPage.css";
import axios from "axios";
import { getDurationText, getCreatedDate, secondsToHHMMSS, getSize, getCookie, OpenLocalPlayerDebrid } from '../utils'


function DebridPlayerPage() {
  // const params = useParams();
  // const [videoID, SetVideoID] = useState(params.id);
  const SUPPORTED_VIDEO_EXTENSIONS = ["mp4", "webm", "ogg", "ogv", "mov", "m4v", "3gp"];

  let [searchParams, setSearchParams] = useSearchParams();
  const [videoID, SetVideoID] = useState(searchParams.get("id") || "");
  const [inputURL, SetInputURL] = useState(searchParams.get("url") || "");
  const [subtitleURL, SetSubtitleURL] = useState(searchParams.get("subs") || "");
  const [originalSubtitleURL, SetOriginalSubtitleURL] = useState(searchParams.get("subs") || "");
  const [videoTitle, SetVideoTitle] = useState(searchParams.get("title") || "");
  const [callbackID, SetCallbackID] = useState(searchParams.get("cid") || "");
  const [externalDebridID, SetExternalDebridID] = useState(null);

  const [volume, SetVolume] = useState(0);
  const [progress, SetProgress] = useState(0);
  const [clickToSkip, SetClickToSkip] = useState(false);
  const [videoData, SetVideoData] = useState({});
  const [videoFound, SetVideoFound] = useState(true);
  const [videoSupported, SetVideoSupported] = useState(true);
  const [watchTime, SetWatchTime] = useState(0);
  const [loading, SetLoading] = useState(true);
  const [favorite, SetFavorite] = useState(false);
  const [relatedVideos, SetRelatedVideos] = useState([]);
  const [callbackData, SetCallbackData] = useState([]);
  const [externalDebridData, SetExternalDebridData] = useState([]);
  const [debridError, SetDebridError] = useState(null);
  const [downloadedSubs, SetDownloadedSubs] = useState([]);
  
  const [views, SetViews] = useState(0);
  const navigate = useNavigate();

  const VideoDetailsRef = useRef(null);

  const { isDragging, localVideoURL, isLocalFile, localSubtitleText } = useLocalFileDrop((file, meta) => {
    SetVideoData((prev) => ({
      ...prev,
      ...meta,
      poster: undefined,
      badge: null,
    }));
    SetVideoTitle(file.name);
    SetVideoSupported(SUPPORTED_VIDEO_EXTENSIONS.includes(meta.extention));
    SetVideoFound(true);
    SetLoading(false);
    SetWatchTime(0);
    SetViews(0);
    SetSubtitleURL("");
  });

  useEffect(() => {
    return () => {
      if (localVideoURL) {
        URL.revokeObjectURL(localVideoURL);
      }
    };
  }, [localVideoURL]);


  useEffect(() => {
    window.history.pushState(null, "", window.location.href);

    const handlePopState = () => {
      window.history.pushState(null, "", window.location.href);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [navigate]);


  useEffect(() => {
    axios({
        method: "get",
        url: "/api/volume",
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken')
        },
      }).then((response) => {
        SetVolume(response.data.volume_level);
        SetClickToSkip(response.data.click_to_skip);
    });

    if (videoID){
      axios({
        method: "get",
        url: "/api/videos/debrid/" + videoID,
      }).then((response) => {
        // console.log(response.data);
        
        SetProgress(response.data.progress)
        SetVideoData(response.data)
        SetWatchTime(response.data.watch_time)
        SetRelatedVideos(response.data.related_videos)
        SetVideoTitle(response.data.title)
        SetVideoSupported(SUPPORTED_VIDEO_EXTENSIONS.includes(response.data.extention?.toLowerCase()))
        document.title = response.data.title;
        SetVideoFound(true)
        SetFavorite(response.data.favourite)
        SetLoading(false)
      })
      .catch((error) => {
        // console.log(error.response.data);
        SetDebridError(error.response?.data || null);
        SetVideoFound(false)
        SetLoading(false)
      });

      axios({
        method: "post",
        url: "/api/videos/debrid/" + videoID + "/viewincr",
        headers: {
                'Accept': 'application/json',
                'Content-Type': 'application/json',
                'X-CSRFToken': getCookie('csrftoken')
              }
        }).then((response) => {
          SetViews(response.data.views)
        });
    }else if (inputURL){
      axios({
        method: "get",
        url: "/api/debrid/details",
        params: {
          debridURL: inputURL,
          originalSubtitleURL: originalSubtitleURL,
          videoTitle: videoTitle,
          callbackID: callbackID,
        },
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken')
        },
      }).then((response) => {
        // console.log(response.data)
        if (!videoTitle){
          SetVideoTitle(response.data.title)
          document.title = response.data.title;
        }else{
          document.title = videoTitle;
        }

        if (response.data.debrid_ext_id) {
          SetExternalDebridData(response.data);
          SetExternalDebridID(response.data.debrid_ext_id);
          if (!callbackID) {
            SetProgress(response.data.progress)
            SetWatchTime(response.data.watch_time)
            SetFavorite(response.data.favourite)
          }
        }

        if (response.data.views){
          SetViews(response.data.views)
        }

        if (response.data.subtitle_url) {
          SetSubtitleURL(response.data.subtitle_url)
          SetOriginalSubtitleURL(response.data.subtitle_url)
        }

        SetVideoData(response.data);
        SetRelatedVideos(response.data.related_videos)
        SetVideoSupported(SUPPORTED_VIDEO_EXTENSIONS.includes(response.data.extention?.toLowerCase()))
        SetVideoFound(true)
        SetLoading(false)
        
      }).catch((error) => {
        // console.log(error.response.data);
        SetDebridError(error.response?.data || null);
        SetVideoFound(false)
        SetLoading(false)
      });;
    }

    if(callbackID){
      axios({
        method: "get",
        url: "/api/videos/" + callbackID,
      }).then((response) => {
        SetCallbackData(response.data);
        SetProgress(response.data.progress)
        SetWatchTime(response.data.watch_time)
        SetFavorite(response.data.favourite)
      })
    }

  }, []);

  // useEffect(() => {
  //   console.log(relatedVideos);
  // }, [relatedVideos]);


  const handleDeleteVideo = (id) => {
    SetVideoData(prev => prev.filter(v => v.id !== id));
  };

  const handleImportedReupload = (debrid_id, debrid_hash) => {
    axios({
        method: "post",
        url: "/api/debrid-files/imported/re-upload",
        data: {
          debrid_id: debrid_id,
          debrid_hash: debrid_hash
        },
      }).then((response) => {
        window.location.href = "/debrid/manager"
    });
  };
  

  const HandleFavorite = (id, url, title, is_favourite) => {
    axios({
      method: "put",
      url: "/api/videos/debrid/" + id + "/update",
      data: {
        id: id,
        title: title,
        url: url,
        favourite: is_favourite,
      }
    }).then((response) => {
      let favStatus = Boolean(response.data.favourite)
      SetFavorite(favStatus)
    });
  };


  const updateProgress = (progress, watchTime, currentVolume) => {
    if (volume!=currentVolume){
      SetVolume(currentVolume)
      axios({
        method: "post",
        url: "/api/volume",
        data: {
          volume: currentVolume
        },
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken')
        },
      });
    }

    if (videoID){
      sendProgressUpdate("/api/videos/debrid/" + videoData.id + "/update", progress, watchTime)
    }else if (callbackID){
      sendProgressUpdate("/api/videos/" + callbackID + "/update", progress, watchTime)
    }else if (externalDebridID){
      sendProgressUpdate("/api/videos/debrid-ext/" + externalDebridID + "/update", progress, watchTime)
    }
  }

  const sendProgressUpdate = (url, progress, watchTime) => {
    axios({
        method: "patch",
        url: url,
        data: {
          progress: progress,
          watch_time: watchTime,
        },
        headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json',
            'X-CSRFToken': getCookie('csrftoken')
          },
      }).then((response) => {
        // console.log(url, data, progress, watchTime, response.data.watch_time);
        
        SetWatchTime(response.data.watch_time)
      });
  }

  useEffect(() => {
      const el = VideoDetailsRef.current;
      if (!el) return;
  
      let fontSize = 32; // starting font size in px
      el.style.fontSize = fontSize + "px";
  
      while (el.scrollWidth > el.offsetWidth && fontSize > 10) {
          fontSize--;
          el.style.fontSize = fontSize + "px";
      }
    }, [videoTitle]);

  const downloadSubs = (movie_id) => {
    SetLoading(true)
    axios({
        method: "post",
        url: "/api/dl-subs",
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-CSRFToken': getCookie('csrftoken')
        },
        data: {
          "movie_id": movie_id
        },
      }).then((response) => {
        SetLoading(false)
        SetDownloadedSubs(response.data);
      });
  };

  const loadSub = (sub) => {
    SetSubtitleURL(sub.url);
  };

  const loadOriginalSub = () => {
    SetSubtitleURL(originalSubtitleURL);
  };

  return (
      <div>
        <DragDropOverlay visible={isDragging} />
        {videoFound && (
          <div className="video-player-container">
            <div className="video-player-box">
              { videoSupported
                ? (
                  <ResponsivePlayer
                    url={isLocalFile ? localVideoURL : videoData.url}
                    title={videoTitle}
                    subtitle={subtitleURL}
                    isLocalFile={isLocalFile}
                    localSubtitleText={localSubtitleText}
                    poster={isLocalFile ? undefined : videoData.poster}
                    progress={isLocalFile ? 0 : progress}
                    watchTime={isLocalFile ? 0 : watchTime}
                    updateProgressCallback={updateProgress}
                    initialVolume={volume}
                    clickToSkip={clickToSkip}
                  />
                ) : (
                  <div className="unsupported-format-box">
                    <img className="unsupported-format-poster" src={videoData.poster} alt="" />
                    <div className='unsupported-format-buttons-box'>
                      <div className='unsupported-player-button' onClick={() => OpenLocalPlayerDebrid(videoData.url, "pot", subtitleURL)}>
                        <img src="/static/images/play-red.svg" width="70px" height="70px" />
                      </div>
                      <div className='unsupported-player-button' onClick={() => OpenLocalPlayerDebrid(videoData.url, "vlc", subtitleURL)}>
                        <img src="/static/images/vlc.png" width="70px" height="70px" />
                      </div>
                    </div>
                  </div>
                )
              }
              
              <div className="video-player-details">
                <div className={`video-player-title  ${favorite ? "fav-text" : ""}`}>
                  <h1 ref={VideoDetailsRef}>{videoTitle}</h1>
                </div>
                <div className="video-player-details-pane">
                  <div style={{"cursor": "pointer"}} onClick={() => window.open("/admin/videos/debridvideo/"+ videoData.id +"/change/", '_blank').focus()}> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0zM8 3.5a.5.5 0 0 0-1 0V9a.5.5 0 0 0 .252.434l3.5 2a.5.5 0 0 0 .496-.868L8 8.71V3.5z"/>
                    </svg>
                    {getDurationText(videoData.duration)}
                  </div>
                  <div> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M4 .5a.5.5 0 0 0-1 0V1H2a2 2 0 0 0-2 2v1h16V3a2 2 0 0 0-2-2h-1V.5a.5.5 0 0 0-1 0V1H4V.5zm5.402 9.746c.625 0 1.184-.484 1.184-1.18 0-.832-.527-1.23-1.16-1.23-.586 0-1.168.387-1.168 1.21 0 .817.543 1.2 1.144 1.2z"/>
                      <path d="M16 14V5H0v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2zm-6.664-1.21c-1.11 0-1.656-.767-1.703-1.407h.683c.043.37.387.82 1.051.82.844 0 1.301-.848 1.305-2.164h-.027c-.153.414-.637.79-1.383.79-.852 0-1.676-.61-1.676-1.77 0-1.137.871-1.809 1.797-1.809 1.172 0 1.953.734 1.953 2.668 0 1.805-.742 2.871-2 2.871zm-2.89-5.435v5.332H5.77V8.079h-.012c-.29.156-.883.52-1.258.777V8.16a12.6 12.6 0 0 1 1.313-.805h.632z"/>
                    </svg>
                    {getCreatedDate(videoData.added)} 
                  </div>
                  <div> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M12.5 0H5.914a1.5 1.5 0 0 0-1.06.44L2.439 2.853A1.5 1.5 0 0 0 2 3.914V14.5A1.5 1.5 0 0 0 3.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 12.5 0Zm-7 2.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2 0a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2.75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 1.5 0Zm1.25-.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Z"/>
                    </svg>
                    {getSize(videoData.size)} 
                  </div>
                  <div> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"/>
                      <path d="M0 8s3-5.5 8-5.5S16 8 16 8s-3 5.5-8 5.5S0 8 0 8zm8 3.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z"/>
                    </svg>
                    {views}
                  </div>
                  <div> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M2.5 13.5A.5.5 0 0 1 3 13h10a.5.5 0 0 1 0 1H3a.5.5 0 0 1-.5-.5zM2 2h12s2 0 2 2v6s0 2-2 2H2s-2 0-2-2V4s0-2 2-2z"/>
                    </svg>
                    {videoData.height} x {videoData.width} </div>
                  <div> 
                    <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                      <path d="M9 5a.5.5 0 0 0-1 0v3H6a.5.5 0 0 0 0 1h2.5a.5.5 0 0 0 .5-.5V5z"/>
                      <path d="M4 1.667v.383A2.5 2.5 0 0 0 2 4.5v7a2.5 2.5 0 0 0 2 2.45v.383C4 15.253 4.746 16 5.667 16h4.666c.92 0 1.667-.746 1.667-1.667v-.383a2.5 2.5 0 0 0 2-2.45V8h.5a.5.5 0 0 0 .5-.5v-2a.5.5 0 0 0-.5-.5H14v-.5a2.5 2.5 0 0 0-2-2.45v-.383C12 .747 11.254 0 10.333 0H5.667C4.747 0 4 .746 4 1.667zM4.5 3h7A1.5 1.5 0 0 1 13 4.5v7a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 3 11.5v-7A1.5 1.5 0 0 1 4.5 3z"/>
                    </svg>
                    {secondsToHHMMSS(watchTime)} 
                  </div>
                    {videoData.badge && (
                      <div> 
                        {videoData.badge} 
                      </div>
                    )}
                    {videoData.extention && (
                      <div> 
                        {videoData.extention.toUpperCase()} 
                      </div>
                    )}
                    <div className='video-player-button' onClick={() => OpenLocalPlayerDebrid(videoData.url, "pot", subtitleURL)}>  
                      <img src="/static/images/play-red.svg"  width="25px" height="25px" ></img>
                      <span className='video-player-button-text'>Open Pot Player</span>
                    </div>
                    <div className='video-player-button' onClick={() => OpenLocalPlayerDebrid(videoData.url, "vlc", subtitleURL)}>  
                      <img src="/static/images/vlc.png"  width="25px" height="25px" ></img>
                      <span className='video-player-button-text'>Open VLC Player</span>
                    </div>
                    {!favorite && videoID && (<div className='video-player-button' onClick={() => {HandleFavorite(videoData.id, videoData.url, videoData.title, !favorite)}}>
                      <img src="/static/images/like-add.svg" width="25px" height="25px" alt="" />
                      <span className='video-player-button-text'>Add to favourites</span>
                    </div>)}
                    
                    {favorite && videoID && (<div className='video-player-button' onClick={() => {HandleFavorite(videoData.id, videoData.url, videoData.title, !favorite)}}>
                      <img src="/static/images/like-remove.svg" width="25px" height="25px" alt="" />
                      <span className='video-player-button-text'>Remove from favourites</span>
                    </div>)}  

                    {!favorite && callbackID && callbackData &&  (<div className='video-player-button' onClick={() => {HandleFavorite(callbackData.id, callbackData.url, callbackData.title, !favorite)}}>
                      <img src="/static/images/like-add.svg" width="25px" height="25px" alt="" />
                      <span className='video-player-button-text'>Add to favourites</span>
                    </div>)}
                    
                    {favorite && callbackID && callbackData && (<div className='video-player-button' onClick={() => {HandleFavorite(callbackData.id, callbackData.url, callbackData.title, !favorite)}}>
                      <img src="/static/images/like-remove.svg" width="25px" height="25px" alt="" />
                      <span className='video-player-button-text'>Remove from favourites</span>
                    </div>)}

                    {videoData.jt_data && videoData.jt_data.j_trailer && (<div className='video-player-button' onClick={() => window.open(videoData.jt_data.j_trailer)}>  
                      <img src="/static/images/binocular.svg"  width="25px" height="25px" ></img>
                      <span className='video-player-button-text'>Open Trailer</span>
                    </div>)}

                    {videoData.jt_data && videoData.jt_data.j_sub && (<div className='video-player-button' onClick={() => window.open(videoData.jt_data.j_sub)}>  
                      <img src="/static/images/subtitle.svg"  width="25px" height="25px" ></img>
                      <span className='video-player-button-text'>Find Subs</span>
                    </div>)}

                    {videoData.movie_id && (<div className='video-player-button' onClick={() => {downloadSubs(videoData.movie_id)}}>  
                      <img src="/static/images/dl-subtitle.png"  width="25px" height="25px" ></img>
                      <span className='video-player-button-text'>Download Subs</span>
                    </div>)}
                  
                    <DebridAddURLBox newtab={false}/>
                </div>

                {downloadedSubs.length > 0 && (
                  <div className="downloaded-subs-pane">
                    {originalSubtitleURL && (
                      <button
                        type="button"
                        className={`downloaded-subs-load-btn${subtitleURL === originalSubtitleURL ? " active" : ""}`}
                        onClick={loadOriginalSub}
                      >
                        Original
                      </button>
                    )}
                    {downloadedSubs
                      .filter((sub) => sub.url !== originalSubtitleURL)
                      .map((sub, i) => {
                        const isActive = subtitleURL === sub.url;
                        return (
                          <button
                            type="button"
                            key={sub.url + i}
                            className={`downloaded-subs-load-btn${isActive ? " active" : ""}`}
                            onClick={() => loadSub(sub)}
                          >
                            {`${sub.title} - ${sub.size}`}
                          </button>
                        );
                      })}
                  </div>
                )}

                {videoData.parent_title && videoData.parent_hash &&(
                  <div className="video-player-series-pane">
                    <a href={"/debrid?parent="+videoData.parent_hash}>{videoData.parent_title}</a>
                  </div>
                )}
                
              </div>

              <div className="debrid-adverts-container">
                  {relatedVideos.map((data, i) => (
                    <DebridCard
                      key={data["id"]}
                      vidid={data["id"]}
                      title={data["title"]}
                      views={data["views"]}
                      favorite={data["favourite"]}
                      poster={data["poster"]}
                      progress={data["progress"]}
                      duration={data["duration"]}
                      created={data["added"]}
                      badge={data["badge"]}
                      watchTime={data["watch_time"]}
                      size={data["size"]}
                      debrid_link={data["debrid_link"]}
                      extention={data["extention"]}
                      onDelete={handleDeleteVideo}
                    />
                  ))}
                </div>
            </div>
          </div>
        )}
        {!videoFound && (
          <div>
            <div id="error-box"></div>
            <div className="video-not-found"> 
              <img src="/static/images/404-no-video.svg" alt="" />
              {debridError && (
                <div className="debrid-error-details">
                  <div className="debrid-error-message">{debridError.error}</div>
                  {debridError.title && <div className="debrid-error-parent">{debridError.title}</div>}
                  {debridError.parent && debridError.parent.title && <div className="debrid-error-parent">{debridError.parent.title}</div>}
                  {debridError.status && <div className="debrid-error-status">{debridError.status}</div>}
                  {debridError.debrid_link && (
                    <a className="debrid-error-link" href={debridError.debrid_link} target="_blank" rel="noreferrer">
                      {debridError.debrid_link}
                    </a>
                  )}
                  {debridError.parent && debridError.parent.hash && (
                    <div className="debrid-error-reupload" onClick={() => handleImportedReupload(debridError.parent.debrid_id, debridError.parent.hash)}>Re Upload Parent</div>)
                  }
                  <DebridAddURLBox newtab={true}/>
                </div>
              )}
            </div>
          </div>
        )}
        {loading && (
            <Spinner 
                visible = {loading}
                color = "#ff0000"
            />
        )}
      </div>
  );
}

export default DebridPlayerPage;