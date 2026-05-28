import { useSearchParams } from 'react-router-dom';
import { React, useEffect, useState, useRef } from "react";
import { getSize } from '../utils'
import "../../../static/css/pages/DebridManagerPage.css";
import Spinner from "../utils/Spinner";
import axios from "axios";
import DebridFileCard from "../debrid/DebridFileCard";
import Paginator from '../utils/Paginator';

function DebridManagerPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [debridData, SetDebridData] = useState([]);
  const [loading, SetLoading] = useState(false);
  const [importing, SetImporting] = useState(false);
  const [managerMode, SetManagerMode] = useState(false);
  const [debridFilesData, SetDebridFilesData] = useState([]);
  const [dd_page_no, SetDD_page_no] = useState(1);
  const [df_page_no, SetDF_page_no] = useState(1);
  const [df_numberOfPages, SetDF_NumberOfPages] = useState(0);
  const [df_videoCount, SetDF_VideoCount] = useState(0);
  const [selectedDebridIds, setSelectedDebridIds] = useState(new Set());
  const [clearSelectionTick, setClearSelectionTick] = useState(0);
  const [editedTitles, setEditedTitles] = useState({});
  const [searchQuery, SetSearchQuery] = useState(searchParams.get("query") || "");
  const [sortQuery, SetSortQuery] = useState(searchParams.get("sort_by") || "");
  const [filterQuery, SetFilterQuery] = useState(searchParams.get("filter") || "");

  const [dd_VideosCompleted, SetDD_VideosCompleted] = useState(false);
  const favoritesButtonRef = useRef(null);

  const dd_videosPageLimit = 25
  const df_videosPageLimit = 20

  const handleDeleteRealDebrid = (debrid_id) => {
    SetLoading(true)
    axios({
        method: "post",
        url: "/api/real-debrid/delete",
        data: {
          debrid_id: debrid_id
        },
      }).then((response) => {
        SetDebridData(prev => prev.filter(item => item.id !== debrid_id));
        SetLoading(false)
    });
  };

  const handleDeleteDebridFile = (debrid_id) => {
        SetDebridFilesData(prev => prev.filter(file => file.debrid_id !== debrid_id));
  };

  const handleAdd = (data) => {
    SetLoading(true)
    axios({
        method: "post",
        url: "/api/debrid-files",
        data: {
          debrid_id: data["id"],
          hash: data["hash"],
          title: getTitle(data),
          size: data["bytes"],
          status: data["debrid_status"],
          files: data["files"],
          is_imported: (data["files"] == data["videos"] && data["files"]!=0)
        },
      }).then((response) => {
        SetDebridData(prev => prev.map(item =>
            item.id === data["id"] ? { ...item, status: "pending" } : item
        ));
        SetLoading(false)
    });
  };

  const handleDelete = (ids, clear_videos) => {
    // SetLoading(true)
    const idList = ids.split(",").map(id => id.trim());
    axios({
        method: "post",
        url: "/api/debrid-files/delete",
        data: {
          debrid_id: ids,
          clear_videos: clear_videos
        },
      }).then((response) => {
        RefreshDebridFilesData()
        SetDebridData(prev => prev.map(item =>
            idList.includes(item.id) ? { ...item, status: "" } : item
        ));
        handleClearAll()
        // SetLoading(false)
    });
  };

  const handleImport = (ids, import_all) => {
    SetLoading(true)
    axios({
        method: "post",
        url: "/api/debrid-files/import",
        data: {
          debrid_id: ids,
          import_all: import_all
        },
      }).then((response) => {
        // console.log(response);
        RefreshDebridData()
        handleClearAll()
        RefreshDebridFilesData()
    });
  };

  const handleReUpload = (debrid_id, debrid_hash) => {
    SetLoading(true)
    axios({
        method: "post",
        url: "/api/debrid-files/re-upload",
        data: {
          debrid_id: debrid_id,
          debrid_hash: debrid_hash,
        },
      }).then((response) => {
        SetDebridData(prev => prev.filter(item => item.id !== debrid_id));
        SetLoading(false)
    });
  };

  const RefreshDebridData = () => {
    axios({
        method: "get",
        url: "/api/real-debrid/list",
        params: {
          limit: dd_videosPageLimit,
          page_no: dd_page_no,
        },
      }).then((response) => {
        // console.log(response);
        if (response.data.status == "done"){
            SetDD_VideosCompleted(true)
        }else{
            SetDebridData(response.data.results);
            SetDD_VideosCompleted(!response.data.has_more)
        }
        SetLoading(false)
    });
  };

  const RefreshDebridFilesData = () => {
    axios({
        method: "get",
        url: "/api/debrid-files",
        params: {
          limit: df_videosPageLimit,
          offset: (df_page_no - 1) * df_videosPageLimit,
          query: searchQuery,
          sort_by: sortQuery,
          filter: filterQuery,
        },
      }).then((response) => {
        // console.log(response);
        SetDebridFilesData(response.data.results);
        SetDF_VideoCount(response.data.count);
    });
  };

  const paginatorCallback = (val) => {
    SetDF_page_no(val)
  };


  useEffect(() => {
    if (!managerMode){
        SetLoading(true)
        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
        RefreshDebridData()
    }
  }, [dd_page_no, managerMode]);

  useEffect(() => {
    if (managerMode){
        RefreshDebridFilesData();
        SetDF_page_no(1)
    }
  }, [searchQuery, sortQuery, filterQuery]);

  useEffect(() => {
    if (managerMode){
        RefreshDebridFilesData();
    }
  }, [df_page_no, managerMode]);

  
  useEffect(() => {
      SetDF_NumberOfPages(Math.ceil(df_videoCount/df_videosPageLimit))
  }, [df_videoCount]);

  const onImportComplete = (debrid_id) => {
        RefreshDebridFilesData()
    };

  const handleClearAll = () => {
    setSelectedDebridIds(new Set());
    setClearSelectionTick(t => t + 1);
  };

  const handleSelect = (debrid_id, isChecked) => {
    setSelectedDebridIds(prev => {
      const next = new Set(prev);
      if (isChecked) {
        next.add(debrid_id);
      } else {
        next.delete(debrid_id);
      }
      return next;
    });
  };

  const getTitle = (data) => editedTitles[data["id"]] ?? data["filename"];

  const handleSortOnClick = (e) => {
    let clickedSort = e.currentTarget;
    let clickedText = clickedSort.innerText
      .toLowerCase()
      .replace("latest", "added")
      .replace("surprise", "?")
      .trim();
    let clickedSiblings = clickedSort.parentElement.children;
    let sameButton = [...clickedSort.classList].includes("selected-filter");
    [...clickedSiblings].forEach((sib) =>
      sib.classList.remove("selected-filter")
    );
    if (!sameButton) {
      clickedSort.classList.add("selected-filter");
      SetSortQuery("-" + clickedText);
    } else {
      if (sortQuery === "-" + clickedText && clickedText != "?") {
        clickedSort.classList.add("selected-filter");
        SetSortQuery(clickedText);
      } else {
        SetSortQuery("");
      }
    }
  };

  const handleFilterOnClick = (e) => {
    let clickedSort = e.currentTarget;
    let clickedText = clickedSort.innerText
    if (clickedText == "Not Favourites"){
      clickedText = ""
      favoritesButtonRef.current.innerText = "Favourites"
    }

    if (clickedText == "Favourites" && filterQuery == "Favourites") {
        favoritesButtonRef.current.innerText = "Not Favourites"
        clickedText = "Not Favourites"
    }
    
    SetDF_page_no(1);
    SetFilterQuery(clickedText);

    console.log("filterQuery:", JSON.stringify(filterQuery));
    
  };

  const openRandomSearchVideo = (e) => {
    axios({
      method: "get",
      url: "/api/debrid-files",
      params: {
        limit: 1,
        offset: 1,
        query: searchQuery,
        sort_by: "?",
        filter: filterQuery,
      },
    }).then((response) => {
        if (response.data.results.length>0) {
            window.open("/debrid?parent="+response.data.results[0]["hash"], '_blank');
        }
    });
  }


  return (
    <div className='dark-page'>
        {!managerMode && (<div className='debrid-list-page-container'>
        <div className='real-debrid-title' onClick={() => SetManagerMode(true)}>
            Real Debrid Library
        </div>
        <div className='real-debrid-container-box'> 
            {debridData && (<div className={`real-debrid-container`}>
                {debridData.map((data, i) => {
                    const progress = data["progress"] ?? 0;
                    const canAdd = data["status"] == "" && data["debrid_status"] != "Downloading" && data["debrid_status"] != "Uploading" && data["debrid_status"] != "Error";
                    const isError = data["debrid_status"] == "Error";
                    const statusColors = {
                        imported: { filled: '#2d3a5e', empty: '#232e4e' },
                        pending:  { filled: '#3a3f4d', empty: '#2f333d' },
                    };
                    const colors = statusColors[data["status"]] ?? { filled: '#2e2e2e', empty: '#1d1d1d' };
                    return (
                    <div
                        className={`real-debrid-box status-${data["status"]}${canAdd ? ' can-add' : ''}${isError ? ' is-error' : ''}`}
                        key={data["id"]}
                        style={{ background: colors.empty, position: 'relative', overflow: 'hidden' }}
                    >
                        {progress > 0 && (
                            <div style={{
                                position: 'absolute',
                                top: 0, left: 0,
                                height: '100%',
                                width: `${progress}%`,
                                background: colors.filled,
                                borderRadius: '0 0.6em 0.6em 0',
                                pointerEvents: 'none',
                            }} />
                        )}
                        <div style={{ position: 'relative', zIndex: 1 }}>
                        <div
                            className="real-debrid-filename"
                            contentEditable
                            suppressContentEditableWarning
                            onBlur={(e) => setEditedTitles(prev => ({
                                ...prev,
                                [data["id"]]: e.target.innerText.trim()
                            }))}
                            >
                            {data["filename"]}
                        </div>

                        <div className='real-debrid-details'>  
                            {data["debrid_status"] && (<div className='real-debrid-info real-debrid-status'> 
                                {data["debrid_status"].toUpperCase()}
                            </div> )}

                            {data["progress"] > 0 && (<div className='real-debrid-info real-debrid-status'> 
                                {data["progress"]} %
                            </div> )}

                            <div className='real-debrid-info'> 
                                <svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16">
                                    <path d="M12.5 0H5.914a1.5 1.5 0 0 0-1.06.44L2.439 2.853A1.5 1.5 0 0 0 2 3.914V14.5A1.5 1.5 0 0 0 3.5 16h9a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 12.5 0Zm-7 2.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2 0a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Zm2.75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 1.5 0Zm1.25-.75a.75.75 0 0 1 .75.75v2a.75.75 0 0 1-1.5 0v-2a.75.75 0 0 1 .75-.75Z"/>
                                </svg>
                                {getSize(data["bytes"])}
                            </div> 
                            
                            <div className='real-debrid-info'> 
                                <svg fill="currentColor" width="20" height="20" viewBox="0 -5 46 46">
                                    <path id="_23.Videos" data-name="23.Videos" d="M43,42H5a4,4,0,0,1-4-4V10A4,4,0,0,1,5,6H43a4,4,0,0,1,4,4V38A4,4,0,0,1,43,42ZM12,8H5a2,2,0,0,0-2,2v2h9ZM23,8H14v4h9ZM34,8H25v4h9Zm11,2a2,2,0,0,0-2-2H36v4h9Zm0,4H3V34H45Zm0,22H36v4H34V36H25v4H23V36H14v4H12V36H3v2a2,2,0,0,0,2,2H43a2,2,0,0,0,2-2ZM21.621,29.765A.987.987,0,0,1,21,30a1,1,0,0,1-1-1V19a1,1,0,0,1,1-1,.978.978,0,0,1,.563.2l7.771,4.872a.974.974,0,0,1,.261,1.715Z" transform="translate(-1 -6)" fillRule="evenodd"/>
                                </svg>
                                {data["files"]}
                            </div> 
                            <div className='real-debrid-info'> 
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <path d="M2 12C2 7.28595 2 4.92893 3.46447 3.46447C4.92893 2 7.28595 2 12 2C16.714 2 19.0711 2 20.5355 3.46447C22 4.92893 22 7.28595 22 12C22 16.714 22 19.0711 20.5355 20.5355C19.0711 22 16.714 22 12 22C7.28595 22 4.92893 22 3.46447 20.5355C2 19.0711 2 16.714 2 12Z" stroke="currentColor" strokeWidth="1.5"/>
                                    <path d="M8.5 12.5L10.5 14.5L15.5 9.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                {data["videos"]}
                            </div> 
                            {/* <div className='real-debrid-status'>{data["status"]}</div> */}
                            {/* <div className='real-debrid-info-btn-box'> */}
                            {canAdd && (<div className='real-debrid-info-btn' onClick={() => handleAdd(data)}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <path d="M16.19 2H7.81C4.17 2 2 4.17 2 7.81V16.18C2 19.83 4.17 22 7.81 22H16.18C19.82 22 21.99 19.83 21.99 16.19V7.81C22 4.17 19.83 2 16.19 2ZM17.53 7.53L9.81 15.25H12.83C13.24 15.25 13.58 15.59 13.58 16C13.58 16.41 13.24 16.75 12.83 16.75H8C7.59 16.75 7.25 16.41 7.25 16V11.17C7.25 10.76 7.59 10.42 8 10.42C8.41 10.42 8.75 10.76 8.75 11.17V14.19L16.47 6.47C16.62 6.32 16.81 6.25 17 6.25C17.19 6.25 17.38 6.32 17.53 6.47C17.82 6.76 17.82 7.24 17.53 7.53Z" fill="currentColor"/>
                                </svg>
                                <div className='real-debrid-info-btn-text'>Add</div> 
                            </div> )}
                            {data["status"] != "" && (<div className='real-debrid-info-btn' onClick={() => handleDelete(data["id"], false)}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <path d="M6 7V18C6 19.1046 6.89543 20 8 20H16C17.1046 20 18 19.1046 18 18V7M6 7H5M6 7H8M18 7H19M18 7H16M10 11V16M14 11V16M8 7V5C8 3.89543 8.89543 3 10 3H14C15.1046 3 16 3.89543 16 5V7M8 7H16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                </svg>
                                <div className='real-debrid-info-btn-text'>Delete</div> 
                            </div> )}

                            <div className='real-debrid-info-btn' onClick={() => handleDeleteRealDebrid(data["id"])}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <g id="Edit / Remove_Minus_Circle">
                                        <path id="Vector" d="M8 12H16M12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12C21 16.9706 16.9706 21 12 21Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                                    </g>
                                </svg>
                                <div className='real-debrid-info-btn-text'>Remove</div> 
                            </div>

                            {isError && (<div className='real-debrid-info-btn' onClick={() => handleReUpload(data["id"], data["hash"])}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                    <path fillRule="evenodd" clipRule="evenodd" d="M12 15.75C12.4142 15.75 12.75 15.4142 12.75 15V4.02744L14.4306 5.98809C14.7001 6.30259 15.1736 6.33901 15.4881 6.06944C15.8026 5.79988 15.839 5.3264 15.5694 5.01191L12.5694 1.51191C12.427 1.34567 12.2189 1.25 12 1.25C11.7811 1.25 11.573 1.34567 11.4306 1.51191L8.43056 5.01191C8.16099 5.3264 8.19741 5.79988 8.51191 6.06944C8.8264 6.33901 9.29988 6.30259 9.56944 5.98809L11.25 4.02744L11.25 15C11.25 15.4142 11.5858 15.75 12 15.75Z" fill="currentColor"/>
                                    <path d="M16 9C15.2978 9 14.9467 9 14.6945 9.16851C14.5853 9.24148 14.4915 9.33525 14.4186 9.44446C14.25 9.69667 14.25 10.0478 14.25 10.75L14.25 15C14.25 16.2426 13.2427 17.25 12 17.25C10.7574 17.25 9.75004 16.2426 9.75004 15L9.75004 10.75C9.75004 10.0478 9.75004 9.69664 9.58149 9.4444C9.50854 9.33523 9.41481 9.2415 9.30564 9.16855C9.05341 9 8.70227 9 8 9C5.17157 9 3.75736 9 2.87868 9.87868C2 10.7574 2 12.1714 2 14.9998V15.9998C2 18.8282 2 20.2424 2.87868 21.1211C3.75736 21.9998 5.17157 21.9998 8 21.9998H16C18.8284 21.9998 20.2426 21.9998 21.1213 21.1211C22 20.2424 22 18.8282 22 15.9998V14.9998C22 12.1714 22 10.7574 21.1213 9.87868C20.2426 9 18.8284 9 16 9Z" fill="currentColor"/>
                                </svg>
                                <div className='real-debrid-info-btn-text'>Re-Upload</div> 
                            </div>)}

                            

                            {/* </div>  */}
                        </div>
                        </div> 
                    </div>
                    );
                })}
            </div>)}

            {!loading && (<div className="pagination-container">
                {dd_page_no>1 && (<button className="pagination-btn" onClick={() => SetDD_page_no(Math.max(Number(dd_page_no) - 1, 1))} >
                    Prev
                </button>)}
                {dd_page_no>1 && (<span className="pagination-pagenum">{dd_page_no}</span>)}
                {!dd_VideosCompleted && (<button className="pagination-btn" onClick={() => SetDD_page_no(Number(dd_page_no) + 1)} >
                    Next
                </button>)}
                </div>)}
            </div>
        </div>)}

        {managerMode && (<div className='debrid-list-page-container'>
            <div className='real-debrid-title' onClick={() => SetManagerMode(false)}>
                Debrid Manager
            </div>

            <div className="debrid-files-input-container ">
                <div className="debrid-input-box">
                    <div>
                        <div className="debrid-add-page" onClick={() => window.open("/debrid/add").focus()}>
                        Add Video
                        </div>
                    </div>
                    <input
                        type="url"
                        value={searchQuery}
                        onChange={(e) => SetSearchQuery(e.target.value)}
                        placeholder="Search Debrid Videos..."
                        className="debrid-url-input debrid-files-search-input"
                    />
                </div>

                <div className="search-page-filter-box">
                    <div className="search-page-sort" onClick={handleSortOnClick}>
                    <span>Latest</span>
                    {sortQuery === "-added" && (
                        <img
                        src="/static/images/down.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    {sortQuery === "added" && (
                        <img
                        src="/static/images/up.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    </div>
                    <div className="search-page-sort" onClick={handleSortOnClick}>
                    <span>Title</span>
                    {sortQuery === "-title" && (
                        <img
                        src="/static/images/down.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    {sortQuery === "title" && (
                        <img
                        src="/static/images/up.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    </div>
                    <div className="search-page-sort" onClick={handleSortOnClick}>
                    <span>Size</span>
                    {sortQuery === "-size" && (
                        <img
                        src="/static/images/down.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    {sortQuery === "size" && (
                        <img
                        src="/static/images/up.png"
                        alt=""
                        className="sort-direction"
                        />
                    )}
                    </div>
                    <div className="search-page-sort" onClick={handleSortOnClick}>
                        <span>Views</span>
                        {sortQuery === "-views" && (
                            <img
                            src="/static/images/down.png"
                            alt=""
                            className="sort-direction"
                            />
                        )}
                        {sortQuery === "views" && (
                            <img
                            src="/static/images/up.png"
                            alt=""
                            className="sort-direction"
                            />
                        )}
                    </div>
                    <div className={`search-page-filter debrid-search-page-filter ${["Favourites", "Not Favourites"].includes(filterQuery) ? "selected-filter" : ""}`} onClick={handleFilterOnClick}>
                        <span ref={favoritesButtonRef}>Favourites</span>
                    </div>
                    
                    
                    <div className="search-page-sort" onClick={handleSortOnClick}>
                        <span>Surprise</span>
                    </div>
                
                    <div>
                        <img
                        src="/static/images/dice.png"
                        alt=""
                        className="random-button"
                        onClick={openRandomSearchVideo}
                        />
                    </div>
                </div>
            
                <div className='debrid-list-import-container'>
                    <div onClick={() => handleImport("", true)}>
                        <span>Import All</span>
                    </div>

                    {selectedDebridIds.size > 0 && (<div onClick={() => handleImport(Array.from(selectedDebridIds).join(","), false)}>
                        Import ({selectedDebridIds.size})
                    </div>)}

                    {selectedDebridIds.size > 0 && (<div onClick={() => handleDelete(Array.from(selectedDebridIds).join(","), true)}>
                        Delete ({selectedDebridIds.size})
                    </div>)}
                    
                    {selectedDebridIds.size > 0 && (
                        <div onClick={handleClearAll}>
                            Clear All 
                        </div>
                    )}
                </div>
            </div>

            <div className="debrid-adverts-container">
                {debridFilesData.map((data, i) => (
                    <DebridFileCard
                        key={data["id"]}
                        id={data["id"]}
                        debrid_id={data["debrid_id"]}
                        title={data["title"]}
                        hash={data["hash"]}
                        status={data["status"]}
                        is_imported={data["is_imported"]}
                        size={data["size"]}
                        files={data["files"]}
                        importing={data["importing"]}
                        videos={data["videos"]}
                        posters={data["posters"]}
                        task_id={data["task_id"]}
                        favorite={data["favourite"]}
                        onDelete={handleDeleteDebridFile}
                        onImportComplete= {onImportComplete}
                        onSelect={handleSelect}
                        clearSelectionTick={clearSelectionTick}
                    />
                ))}
            </div>

            <div className="search-page-pagination-container">
                {df_page_no && (
                    <Paginator pageNo={df_page_no} numberOfPages={df_numberOfPages} paginatorCallback={paginatorCallback}/>
                )}
            </div>
        </div>)}

        {(importing || loading) && (
            <Spinner 
                visible = {(importing || loading)}
                color = "#ff0000"
            />
        )}
    </div>
  );
}

export default DebridManagerPage;