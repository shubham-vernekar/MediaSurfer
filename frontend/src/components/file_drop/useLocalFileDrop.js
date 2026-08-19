import { useState, useEffect, useRef } from "react";
import useFileDrop from "./useFileDrop";

const SUPPORTED_SUBTITLE_EXTENSIONS = ["srt", "vtt", "ssa", "sub"];

export default function useLocalFileDrop(onVideoMetadata) {
  const [localVideoURL, SetLocalVideoURL] = useState(null);
  const [isLocalFile, SetIsLocalFile] = useState(false);
  const [localSubtitleText, SetLocalSubtitleText] = useState(null);
  const localVideoURLRef = useRef(null);

  const isDragging = useFileDrop((file) => {
    const extension = file.name.split(".").pop().toLowerCase();

    if (SUPPORTED_SUBTITLE_EXTENSIONS.includes(extension)) {
      // console.log("Subtitle file dropped:", file.name);
      const reader = new FileReader();
      reader.onload = (e) => {
        SetLocalSubtitleText(e.target.result);
      };
      reader.readAsText(file);
      return; 
    }

    // console.log("Video file dropped:", file.name);
    if (localVideoURLRef.current) {
      URL.revokeObjectURL(localVideoURLRef.current);
    }
    const objectUrl = URL.createObjectURL(file);
    localVideoURLRef.current = objectUrl;

    SetLocalSubtitleText(null);
    SetLocalVideoURL(objectUrl);
    SetIsLocalFile(true);
    document.title = file.name;

    const probeVideo = document.createElement("video");
    probeVideo.preload = "metadata";
    probeVideo.onloadedmetadata = () => {
      if (onVideoMetadata) {
        onVideoMetadata(file, {
          duration: probeVideo.duration,
          height: probeVideo.videoHeight,
          width: probeVideo.videoWidth,
          size: Math.round((file.size / 1048576) * 1000) / 1000,
          extention: extension,
        });
      }
    };
    probeVideo.src = objectUrl;
  });

  useEffect(() => {
    return () => {
      if (localVideoURLRef.current) {
        URL.revokeObjectURL(localVideoURLRef.current);
      }
    };
  }, []);

  return { isDragging, localVideoURL, isLocalFile, localSubtitleText };
}