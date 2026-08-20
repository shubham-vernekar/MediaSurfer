import '../../../static/css/video/VideoButtonsBlock.css';
import { React, useRef, useEffect, useState } from "react";
import { OpenLocalPlayer, OpenFolder } from '../utils'
import Spinner from "../utils/Spinner";
import axios from "axios";

function VideoButtonsBlock(props) {
    const [loading, SetLoading] = useState(false);

    const openGator = (movie_id, subtitle_url, vidid) => {
        SetLoading(true)
        axios({
            method: "get",
            url: "/api/gator",
            params: {
                "movie_id": movie_id,
                "subs": subtitle_url,
            },
        }).then((response) => {
            SetLoading(false)

            if (response.data.download_link){
                const params = new URLSearchParams({
                url: response.data.download_link
            });

            if (response.data.subs) {
                params.append("subs", response.data.subs);
            }

            if (response.data.title) {
                params.append("title", response.data.title);
            }
            params.append("cid", vidid);

            window.open(`/debrid/player?${params.toString()}`, '_blank');

            }else{
                console.log(response.data);
            }
        });
    };

    
  return (
    <div className="video-advert-buttons-container">
        <div className='video-advert-button' onClick={() => OpenLocalPlayer(props.vidid)}> 
            <svg className='video-advert-button-text-svg' width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
            <path d="M6.79 5.093A.5.5 0 0 0 6 5.5v5a.5.5 0 0 0 .79.407l3.5-2.5a.5.5 0 0 0 0-.814l-3.5-2.5z"/>
            <path d="M0 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2V4zm15 0a1 1 0 0 0-1-1H2a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V4z"/>
            </svg>
            <span className='video-advert-button-text'>Open Player</span>
        </div>
        <div className='video-advert-button' onClick={props.handleOnClickDeleteButton} vidid={props.vidid}> 
            <svg className='video-advert-button-text-svg' width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
            <path d="M6.5 1h3a.5.5 0 0 1 .5.5v1H6v-1a.5.5 0 0 1 .5-.5ZM11 2.5v-1A1.5 1.5 0 0 0 9.5 0h-3A1.5 1.5 0 0 0 5 1.5v1H2.506a.58.58 0 0 0-.01 0H1.5a.5.5 0 0 0 0 1h.538l.853 10.66A2 2 0 0 0 4.885 16h6.23a2 2 0 0 0 1.994-1.84l.853-10.66h.538a.5.5 0 0 0 0-1h-.995a.59.59 0 0 0-.01 0H11Zm1.958 1-.846 10.58a1 1 0 0 1-.997.92h-6.23a1 1 0 0 1-.997-.92L3.042 3.5h9.916Zm-7.487 1a.5.5 0 0 1 .528.47l.5 8.5a.5.5 0 0 1-.998.06L5 5.03a.5.5 0 0 1 .47-.53Zm5.058 0a.5.5 0 0 1 .47.53l-.5 8.5a.5.5 0 1 1-.998-.06l.5-8.5a.5.5 0 0 1 .528-.47ZM8 4.5a.5.5 0 0 1 .5.5v8.5a.5.5 0 0 1-1 0V5a.5.5 0 0 1 .5-.5Z"/>
            </svg>
            <span className='video-advert-button-text'>Delete Video</span>
        </div>
        <div className='video-advert-button' onClick={() => OpenFolder(props.vidid)}> 
            <svg className='video-advert-button-text-svg' width="18" height="18" fill="currentColor" viewBox="0 0 16 16">
            <path d="M1 3.5A1.5 1.5 0 0 1 2.5 2h2.764c.958 0 1.76.56 2.311 1.184C7.985 3.648 8.48 4 9 4h4.5A1.5 1.5 0 0 1 15 5.5v.64c.57.265.94.876.856 1.546l-.64 5.124A2.5 2.5 0 0 1 12.733 15H3.266a2.5 2.5 0 0 1-2.481-2.19l-.64-5.124A1.5 1.5 0 0 1 1 6.14V3.5zM2 6h12v-.5a.5.5 0 0 0-.5-.5H9c-.964 0-1.71-.629-2.174-1.154C6.374 3.334 5.82 3 5.264 3H2.5a.5.5 0 0 0-.5.5V6zm-.367 1a.5.5 0 0 0-.496.562l.64 5.124A1.5 1.5 0 0 0 3.266 14h9.468a1.5 1.5 0 0 0 1.489-1.314l.64-5.124A.5.5 0 0 0 14.367 7H1.633z"/>
            </svg>
            <span className='video-advert-button-text'>Open Folder</span>
        </div>
        <div className='video-advert-button' onClick={() => {props.addFavoriteButton(props.vidid, props.title, !props.favorite)}}> 
            {props.favorite && (<svg width="16" height="16" fill="currentColor" className='video-advert-button-text-svg' viewBox="0 0 16 16">
            <path d="M8.931.586 7 3l1.5 4-2 3L8 15C22.534 5.396 13.757-2.21 8.931.586ZM7.358.77 5.5 3 7 7l-1.5 3 1.815 4.537C-6.533 4.96 2.685-2.467 7.358.77Z"/>
            </svg>)}
            {!props.favorite && (<svg width="16" height="16" fill="currentColor" className='video-advert-button-text-svg' viewBox="0 0 16 16">
            <path d="m8 2.748-.717-.737C5.6.281 2.514.878 1.4 3.053c-.523 1.023-.641 2.5.314 4.385.92 1.815 2.834 3.989 6.286 6.357 3.452-2.368 5.365-4.542 6.286-6.357.955-1.886.838-3.362.314-4.385C13.486.878 10.4.28 8.717 2.01L8 2.748zM8 15C-7.333 4.868 3.279-3.04 7.824 1.143c.06.055.119.112.176.171a3.12 3.12 0 0 1 .176-.17C12.72-3.042 23.333 4.867 8 15z"/>
            </svg>)}
            {props.favorite && (<span className='video-advert-button-text'>Del Favorite</span>)}
            {!props.favorite && (<span className='video-advert-button-text'>Add Favorite</span>)}
        </div>
        {props.jtTrailerUrl && (<div className='video-advert-button' onClick={() => window.open(props.jtTrailerUrl)}> 
            <svg width="18" height="18" fill="currentColor" className="video-advert-button-text-svg" viewBox="0 0 16 16">
            <path d="M14 1a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1zM2 0a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V2a2 2 0 0 0-2-2z"/>
            <path d="m8.93 6.588-2.29.287-.082.38.45.083c.294.07.352.176.288.469l-.738 3.468c-.194.897.105 1.319.808 1.319.545 0 1.178-.252 1.465-.598l.088-.416c-.2.176-.492.246-.686.246-.275 0-.375-.193-.304-.533zM9 4.5a1 1 0 1 1-2 0 1 1 0 0 1 2 0"/>
            </svg>
            <span className='video-advert-button-text'>Open Trailer</span>
        </div>)}
        {props.movieID && (<div className='video-advert-button' onClick={() => openGator(props.movieID, props.subtitleURL, props.vidid)}> 
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path fillRule="evenodd" clipRule="evenodd" d="M11.0748 7.50835C9.74622 6.72395 8.25 7.79065 8.25 9.21316V14.7868C8.25 16.2093 9.74622 17.276 11.0748 16.4916L15.795 13.7048C17.0683 12.953 17.0683 11.047 15.795 10.2952L11.0748 7.50835ZM9.75 9.21316C9.75 9.01468 9.84615 8.87585 9.95947 8.80498C10.0691 8.73641 10.1919 8.72898 10.3122 8.80003L15.0324 11.5869C15.165 11.6652 15.25 11.8148 15.25 12C15.25 12.1852 15.165 12.3348 15.0324 12.4131L10.3122 15.2C10.1919 15.271 10.0691 15.2636 9.95947 15.195C9.84615 15.1242 9.75 14.9853 9.75 14.7868V9.21316Z" fill="currentColor"/>
                <path fillRule="evenodd" clipRule="evenodd" d="M12 1.25C6.06294 1.25 1.25 6.06294 1.25 12C1.25 17.9371 6.06294 22.75 12 22.75C17.9371 22.75 22.75 17.9371 22.75 12C22.75 6.06294 17.9371 1.25 12 1.25ZM2.75 12C2.75 6.89137 6.89137 2.75 12 2.75C17.1086 2.75 21.25 6.89137 21.25 12C21.25 17.1086 17.1086 21.25 12 21.25C6.89137 21.25 2.75 17.1086 2.75 12Z" fill="currentColor"/>
            </svg>
            <span className='video-advert-button-text'>Play Gator</span>
        </div>)}

        { loading && (
            <Spinner 
                visible = {loading}
                color = "#ff0000"
            />
        )}
    </div>
  );
}

export default VideoButtonsBlock;
