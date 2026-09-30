import "../../../static/css/video_player/TimeLine.css";

function TimeLine(props) {
  const previewImageStyle = {
    backgroundImage: `url(${props.sprite})`,
    backgroundPosition: "-300px -0px",
    width: "150px",
    height: "84px",
    backgroundRepeat: "no-repeat",
  };

  return (
    <div className="timeline-container" ref={props.timelineContainerRef}>
      <div className="timeline">
        {props.sprite && (<div className="preview-img" ref={props.previewImgRef} style={previewImageStyle}></div>)}
        <div
          className={`preview-time${props.sprite ? " with-sprite" : ""}`}
          ref={props.previewTimeRef}
        >
          0:00
        </div>
        <div className="buffered-bar"></div>
        <div className="thumb-indicator"></div>
      </div>
    </div>
  );
}

export default TimeLine;