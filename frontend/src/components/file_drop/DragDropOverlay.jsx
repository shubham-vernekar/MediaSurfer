import "../../../static/css/file_drop/DragDropOverlay.css";

function DragDropOverlay(props) {
  if (!props.visible) return null;

  return (
    <div className="drag-drop-overlay">
      <div className="drag-drop-overlay-box">
        <svg width="48" height="48" fill="currentColor" viewBox="0 0 16 16">
          <path d="M.5 9.9a.5.5 0 0 1 .5.5v2.5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5a.5.5 0 0 1 1 0v2.5a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2v-2.5a.5.5 0 0 1 .5-.5z"/>
          <path d="M7.646.146a.5.5 0 0 1 .708 0l3 3a.5.5 0 0 1-.708.708L8.5 1.707V11.5a.5.5 0 0 1-1 0V1.707L5.354 3.854a.5.5 0 1 1-.708-.708l3-3z"/>
        </svg>
        <span>Drop file to add</span>
      </div>
    </div>
  );
}

export default DragDropOverlay;