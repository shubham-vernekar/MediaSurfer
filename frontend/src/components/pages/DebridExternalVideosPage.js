import Spinner from "../utils/Spinner";
import { useSearchParams } from 'react-router-dom';
import { React, useEffect, useState } from "react";
import "../../../static/css/pages/DebridExternalVideosPage.css";
import Paginator from "../utils/Paginator";
import DebridExternalVideoCard from "../debrid/DebridExternalVideoCard";
import axios from "axios";
import { getCookie } from '../utils'

function DebridExternalVideosPage() {
  const videosPerPage = 20;
  const [searchParams, setSearchParams] = useSearchParams();
  const [videoData, SetVideoData] = useState([]);
  const [loading, SetLoading] = useState(false);
  const [videoCount, SetVideoCount] = useState(0);
  const [numberOfPages, SetNumberOfPages] = useState(0);
  const [searchQuery, SetSearchQuery] = useState(searchParams.get("query") || "");
  const [sortQuery, SetSortQuery] = useState(searchParams.get("sort_by") || "");
  const [filterQuery, SetFilterQuery] = useState(searchParams.get("filter") || "");
  const [searchTitle, SetSearchTitle] = useState("");

  let page_no = searchParams.get("page") || 1;
  if (page_no < 1) {
    page_no = 1;
  }
  const [currentPageNumber, SetCurrentPageNumber] = useState(page_no);

  useEffect(() => {
    SetLoading(true);
    axios({
      method: "get",
      url: "/api/videos/debrid-ext",
      params: {
        limit: videosPerPage,
        offset: (currentPageNumber - 1) * videosPerPage,
        query: searchQuery,
        sort_by: sortQuery,
        filter: filterQuery,
      },
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-CSRFToken': getCookie('csrftoken')
      },
    }).then((response) => {
        SetVideoData(response.data.results);
        SetVideoCount(response.data.count);
        SetSearchTitle(response.data.context);
        SetLoading(false);
    }).catch(() => {
        SetLoading(false);
    });
  }, [currentPageNumber, searchQuery, sortQuery, filterQuery]);

  useEffect(() => {
    SetNumberOfPages(Math.ceil(videoCount / videosPerPage));
  }, [videoCount]);

  useEffect(() => {
    SetCurrentPageNumber(1);
  }, [searchQuery, sortQuery, filterQuery]);

  const paginatorCallback = (val) => {
    SetCurrentPageNumber(val);
  };

  const handleSortOnClick = (e) => {
    let clickedSort = e.currentTarget;
    let clickedText = clickedSort.innerText
      .toLowerCase()
      .replace("latest", "added")
      .replace("longest", "duration")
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
      if (sortQuery === "-" + clickedText) {
        clickedSort.classList.add("selected-filter");
        SetSortQuery(clickedText);
      } else {
        SetSortQuery("");
      }
    }
  };

  const handleFilterOnClick = (e) => {
    let clickedSort = e.currentTarget;
    let clickedText = clickedSort.innerText;
    if (filterQuery === clickedText) {
      clickedText = "";
    }
    SetFilterQuery(clickedText);
  };

  const clearAllFilters = () => {
    SetSortQuery("");
    SetFilterQuery("");
    SetSearchQuery("");
  };

  return (
    <div>
      <div className="debrid-search-input-container">
        <div className="debrid-search-title">EXTERNAL DEBRID VIDEOS</div>
        <div className="debrid-input-container">
          <div className="debrid-input-box">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => SetSearchQuery(e.target.value)}
              placeholder="Search External Videos..."
              className="debrid-url-input"
            />
          </div>
        </div>
      </div>

      <div className="search-page-filters-container">
        <div className="search-page-filters-left debrid-page-filters-left">
          <div>{videoCount || "No"} videos found</div>
          <div>{searchTitle}</div>
        </div>

        <div className="search-page-filters-right debrid-page-filters-right">
          <div className="search-page-filter-box">
            <div className="search-page-sort selected-filter" onClick={handleSortOnClick}>
              <span>Latest</span>
            </div>
            <div className="search-page-sort" onClick={handleSortOnClick}>
              <span>Longest</span>
            </div>
            <div className="search-page-sort" onClick={handleSortOnClick}>
              <span>Size</span>
            </div>
            <div className="search-page-sort" onClick={handleSortOnClick}>
              <span>Views</span>
            </div>
            <div className="search-page-filter debrid-search-page-filter" onClick={handleFilterOnClick}>
              <span>Favourites</span>
            </div>
            <div className="search-page-filter debrid-search-page-filter" onClick={handleFilterOnClick}>
              <span>Hi-Rez</span>
            </div>
            <div className="search-page-filter debrid-search-page-filter" onClick={handleFilterOnClick}>
              <span>Expired</span>
            </div>
          </div>

          <div className="search-page-clear-filter" onClick={clearAllFilters}>
            Clear
          </div>
        </div>
      </div>

      <div className="ext-video-list-container">
        {videoData.map((data) => (
          <DebridExternalVideoCard
            key={data["id"]}
            title={data["title"]}
            description={data["description"]}
            url={data["url"]}
            views={data["views"]}
            favorite={data["favourite"]}
            duration={data["duration_seconds"]}
            size={data["size"]}
            added={data["added"]}
            lastViewed={data["last_viewed"]}
            progress={data["progress"]}
            watchTime={data["watch_time"]}
            badge={data["badge"]}
            specialTag={data["special_tag"]}
            expired={data["expired"]}
            extention={data["extention"]}
            subtitleBadge={data["subtitle_badge"]}
            subtitleURL={data["subtitle"]}
            callBackID={data["cb_id"]}
          />
        ))}
      </div>

      <div className="search-page-pagination-container">
        {currentPageNumber && (
          <Paginator pageNo={currentPageNumber} numberOfPages={numberOfPages} paginatorCallback={paginatorCallback} />
        )}
      </div>

      {loading && (
        <Spinner visible={loading} color="#ff0000" />
      )}
    </div>
  );
}

export default DebridExternalVideosPage;