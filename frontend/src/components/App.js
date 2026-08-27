import { BrowserRouter, Routes, Route } from "react-router-dom";

import VideoPlayerPage from "./pages/VideoPlayerPage";
import StarsPage from "./pages/StarsPage";
import VideoAdvert from "./pages/VideoAdvert";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import SeriesPage from "./pages/SeriesPage";
import Navbar from "./navbar/Navbar"
import UpdatePage from "./pages/UpdatePage";
import CustomPage from "./pages/CustomPage";
import ScrpPage from "./pages/ScrpPage";
import DebridPage from "./pages/DebridPage";
import DebridManagerPage from "./pages/DebridManagerPage";
import DebridPlayerPage from "./pages/DebridPlayerPage";
import DebridAddVideoPage from "./pages/DebridAddVideoPage";
import ScrpListPage from "./pages/ScrpListPage";
import DebridExternalVideosPage from "./pages/DebridExternalVideosPage";

function App() {
  return (
    <div>
      <Navbar/>
      <BrowserRouter>
        <Routes>
          <Route path="/player/:id" element={<VideoPlayerPage />} />
          <Route path="/stars" element={<StarsPage />} />
          <Route path="/video" element={<VideoAdvert />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/series" element={<SeriesPage />} />
          <Route path="/update" element={<UpdatePage />} />
          <Route path="/custom" element={<CustomPage />} />
          <Route path="/scrp" element={<ScrpPage />} />
          <Route path="/scrp/list" element={<ScrpListPage />} />
          <Route path="/debrid" element={<DebridPage />} />
          <Route path="/debrid/manager" element={<DebridManagerPage />} />
          <Route path="/debrid/player" element={<DebridPlayerPage />} />
          <Route path="/debrid/add" element={<DebridAddVideoPage />} />
          <Route path="/debrid/external" element={<DebridExternalVideosPage />} />
          <Route path="" element={<HomePage />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
