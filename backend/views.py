from typing import Any
from .models import Category, Navbar, Series, UserLevelData , DebridFiles
from .serializer import CategorySerializer, NavbarSerializer, SeriesSerializer , DebridFilesSerializer
from .utils import get_pending_videos, apply_regex, convert_seconds, is_valid_video_url, delete_debrid_file
from .utils import get_debrid_info , generate_poster, unrestrict_link, perform_reupload
from django.utils import timezone
from rest_framework import generics
from django.core.exceptions import FieldError
from django.db.models import Q, F, ExpressionWrapper, BooleanField
from videos.models import Video, DebridVideo, DebridExternalVideos, convert_url
from videos.serializer import DebridVideoSerializer
from stars.models import Star
from videos.serializer import VideoListSerializer
from stars.serializer import StarSerializer
from rest_framework.response import Response
from rest_framework import status
import os
import glob
import shutil
import datetime
import tempfile
import time
import sys
from django.conf import settings
import json
from django.core.management import call_command
from file_read_backwards import FileReadBackwards
from django.contrib.postgres.search import SearchQuery, SearchRank
from collections import defaultdict
from django.http import JsonResponse, HttpResponse
import shortuuid
from urllib.parse import urlparse
import requests
from urllib.parse import unquote
from .tasks import import_debrid_videos
from celery.result import AsyncResult
import re
from io import StringIO
import subprocess
   
class CategoryListCreateAPIView(generics.ListCreateAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

    def get_queryset(self, *args, **kwargs):
        qs = super().get_queryset(*args, **kwargs)
        query = self.request.GET.get("query", None)
        sort_by = self.request.GET.get("sort_by", None)

        if query:
            search_query = SearchQuery(query)
            search_rank = SearchRank(F("search_vector"), search_query)
            title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
            qs = qs.annotate(rank=search_rank, starts_with=title_match).filter(Q(search_vector=search_query)|Q(title__icontains=query)).order_by("-rank").order_by('-starts_with') 

        if sort_by:
            try:
                qs = qs.order_by(sort_by)
            except (FieldError):
                return qs.none()

        return qs

class CategoryDetailAPIView(generics.RetrieveAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

class CategoryUpdateAPIView(generics.UpdateAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    lookup_field = "pk"

    def perform_update(self, serializer):
        return super().perform_update(serializer)

class CategoryDeleteAPIView(generics.DestroyAPIView):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    lookup_field = "pk"

    def perform_destroy(self, instance):
        return super().perform_destroy(instance)

class NavbarListView(generics.ListCreateAPIView):
    queryset = Navbar.objects.all()
    serializer_class = NavbarSerializer

    def get_queryset(self, *args, **kwargs):
        qs = super().get_queryset(*args, **kwargs)
        qs = qs.order_by("-weight")
        return qs
    
    def list(self, request, *args, **kwargs):
        response = super().list(request, args, kwargs)
        qs = self.get_queryset()

        total_watch_time, total_duration = 0, 0
        videos_data = Video.objects.all().values_list('duration')
        all_videos_data = Video.all_objects.all().values_list('watch_time')
        for duration in videos_data:
            total_duration += duration[0].seconds

        for watch_time in all_videos_data:
            total_watch_time += watch_time[0]
        
        response.data["watchtime"] = convert_seconds(total_watch_time, "hours", oneword=True)
        response.data["duration"] = convert_seconds(total_duration, "days", oneword=True)
        response.data["count"] = len(videos_data)
        # response.data["count"] = len(Star.objects.all().filter(Q(poster__isnull=True) | Q(poster__exact='')))
        return response

class SeriesListCreateAPIView(generics.ListCreateAPIView):
    queryset = Series.objects.all()
    serializer_class = SeriesSerializer

    def get_queryset(self, *args, **kwargs):
        qs = super().get_queryset(*args, **kwargs)
        query = self.request.GET.get("query", None)
        sort_by = self.request.GET.get("sort_by", None)
        cast = self.request.GET.get("cast", None)
        categories = self.request.GET.get("categories", None)

        qs = qs.filter(Q(videos__gt = 0))

        if query:
            qs = qs.filter(Q(name__icontains=query))

        if sort_by:
            try:
                qs = qs.order_by(sort_by)
            except (FieldError):
                qs = qs.none()

        if cast:
            qs = qs.filter(Q(cast__icontains=cast))

        if categories:
            qs = qs.filter(Q(categories__icontains=categories))

        return qs

    def list(self, request, *args, **kwargs):
        response = super().list(request, args, kwargs)
        qs = self.get_queryset()
        all_stars = set()

        for records in qs:
            if records.cast:
                all_stars.update([x for x in records.cast.split(",") if x])

        for k, records in enumerate(response.data["results"]):
            video_qs = Video.objects.filter(series__id=records["id"])
            video_data = VideoListSerializer(video_qs, many=True).data 
            response.data["results"][k]["video_data"] = video_data
            
        response.data["all_stars"] = sorted(list(all_stars))
        return response

class MasterSearchView(generics.GenericAPIView):
    def get(self, request):
        query = request.GET.get("query", None)
        videos, cast, categories = [], [], []

        if query:
            search_query = SearchQuery(query)
            search_rank = SearchRank(F("search_vector"), search_query)
            title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
            name_match = ExpressionWrapper(Q(name__istartswith=query), output_field=BooleanField())

            videos = VideoListSerializer(Video.objects.annotate(rank=search_rank, starts_with=title_match).filter(Q(search_vector=search_query)|Q(search_text__icontains=query)).order_by("-rank").order_by('-starts_with')[:8], many=True).data 
            categories = CategorySerializer(Category.objects.annotate(rank=search_rank, starts_with=title_match).filter(Q(search_vector=search_query)|Q(title__icontains=query)).order_by("-rank").order_by('-starts_with')[:5], many=True).data
            cast = StarSerializer(Star.objects.annotate(rank=search_rank, starts_with=name_match).filter(Q(search_vector=search_query)|Q(name__icontains=query)).order_by("-rank").order_by('-starts_with')[:5], many=True).data

        return Response({
            "videos": videos,
            "cast": cast,
            "categories": categories,
        })

class RunScanView(generics.GenericAPIView):
    def post(self, request):
        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
        except UserLevelData.DoesNotExist:
            user_data_object = UserLevelData()

        time_delta = timezone.now() - user_data_object.scan_timestamp
        time_delta_minutes = (time_delta.days*3600*24 + time_delta.seconds)/60

        if not user_data_object.scanning or time_delta_minutes>10:
            call_command('scan')
            return Response({"Status": "Scanning Complete"})
        else:
            return Response({"Status": "Scanning already in progress"})

class UpdateJson(generics.GenericAPIView):

    def get(self, request):
        labels_data = open(os.path.join(settings.BASE_DIR, 'backend/management/commands/labels.json'),'r').read()
        seeds_data = open(os.path.join(settings.BASE_DIR, 'backend/management/commands/directories.json'),'r').read()

        return Response({
                "labels_data" : labels_data,
                "seeds_data" : seeds_data
            })
    
    def post(self, request, *args, **kwargs):
        filename = request.data.get('filename', False)
        data = request.data.get('data', '') 

        if filename:
            try:
                _ = json.loads(data)
                data_file = open(os.path.join(settings.BASE_DIR, f'backend/management/commands/{filename}.json'),'w')
                data_file.write(data)
                data_file.close()
                return Response({
                        "status": "OK",
                        "message": f"{filename} Updated Successfully",
                    })
            except:
                return Response({
                        "status": "Failed",
                        "message": f"{filename} Update Failed",
                    })

        return Response({
                "status": "Failed",
                "message": f"{filename} Not found"
            })

class CategoryNamesListAPIView(generics.GenericAPIView):
    def get(self, request):
        query = request.GET.get("query", None)
        qs = Category.objects.all().order_by("title") 
        if query:
            search_query = SearchQuery(query)
            search_rank = SearchRank(F("search_vector"), search_query)
            title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
            qs = qs.annotate(rank=search_rank, starts_with=title_match).filter(Q(search_vector=search_query)|Q(title__icontains=query)).order_by("-rank").order_by('-starts_with') 
        
        return Response(qs.values_list('title', flat=True))

class FindPending(generics.GenericAPIView):

    def get(self, request):
        get_data = request.GET.get("get_data", False)

        if get_data == "true":
            pending_videos, unsupported_videos = get_pending_videos()
            return Response({
                "pending" : len(pending_videos),
                "pending_videos" : pending_videos,
                "unsupported" : len(unsupported_videos),
                "unsupported_videos" : unsupported_videos
            })
        else:
            try:
                user_data_object = UserLevelData.objects.latest('update_timestamp')
            except UserLevelData.DoesNotExist:
                user_data_object = UserLevelData()

            if user_data_object.scan_timestamp:
                time_delta = timezone.now() - user_data_object.scan_timestamp
                time_delta_minutes = (time_delta.days*3600*24 + time_delta.seconds)/60

                if time_delta_minutes>10:
                    user_data_object.scanning = False
                    user_data_object.save()

                if time_delta_minutes<60:
                    scan_text = "Scanning, " if user_data_object.scanning else ""
                    return Response({
                        "pending" : f"{scan_text}{user_data_object.pending_videos} videos pending",
                        "pending_count" : user_data_object.pending_videos,
                        "unsupported" : f"{user_data_object.unsupported_videos} unsupported videos",
                        "unsupported_count" : user_data_object.unsupported_videos,
                        "scanning" : user_data_object.scanning
                    })

            pending_videos, unsupported_videos = get_pending_videos()
            user_data_object.pending_videos = len(pending_videos)
            user_data_object.unsupported_videos = len(unsupported_videos)
            user_data_object.scan_timestamp = timezone.now()
            user_data_object.update_timestamp = timezone.now()
            user_data_object.save()
            scan_text = "Scanning, " if user_data_object.scanning else ""
            return Response({
                "pending" : f"{scan_text}{len(pending_videos)} videos pending", 
                "pending_count" : len(pending_videos),
                "unsupported" : f"{len(unsupported_videos)} unsupported videos",
                "unsupported_count" : len(unsupported_videos),
                "scanning" : user_data_object.scanning
            })

class OpenFileFolderView(generics.GenericAPIView):
    def post(self, request):
        file_path = request.data.get('file', '') 
        if file_path:
            os.system('start %windir%\explorer.exe /select, "{}"'.format(file_path.replace("/", "\\")))

        return Response({
                "Status": "Success"
            })

class UpdateVolume(generics.GenericAPIView):

    def get(self, request):
        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
        except UserLevelData.DoesNotExist:
            user_data_object = UserLevelData()

        return Response({
                "volume_level" : user_data_object.volume_level,
                "click_to_skip": user_data_object.click_to_skip,
            })

    def post(self, request):
        volume = request.data.get('volume', False)

        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
        except UserLevelData.DoesNotExist:
            user_data_object = UserLevelData()

        if volume:
            try:
                volume = float(volume)
                if volume>=0 and volume<=1:
                    user_data_object.volume_level = float(volume)
                    user_data_object.save()
            except ValueError:
                pass

        return Response({
                "volume_level" : user_data_object.volume_level
            })

class GetScanLogs(generics.GenericAPIView):
    def get(self, request):
        log_folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), r"..\logs")
        log_files = glob.glob(os.path.join(log_folder, "*.log"))
        log_file = max(log_files, key=os.path.getmtime)

        max_lines = request.GET.get("lines", False)
        if max_lines:
            max_lines = int(max_lines)

        log_lines=[]
        with FileReadBackwards(log_file) as frb:
            while True:
                try:
                    log_line = frb.readline()
                except UnicodeDecodeError:
                    continue

                if not log_line:
                    break

                log_lines.append(log_line)

                if max_lines and len(log_lines) > max_lines:
                    break

                if "Starting processing ..." in log_line:
                    break

        log_lines.reverse()        
        return Response({
            "data" : "\n".join(log_lines)
        })

class GetWebScrData(generics.GenericAPIView):

    def __init__(self):

        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
            self.external_sites = user_data_object.external_websites
            all_thumbs_files = self.get_all_files(user_data_object.thumbnails_dir, ["jpg", "jpeg", "png"])
            tag_folders = user_data_object.tag_dirs
        except UserLevelData.DoesNotExist:
            self.external_sites = {}
            all_thumbs_files = []
            tag_folders = {}

        
        self.done_bucket = defaultdict(list)
        for i in all_thumbs_files:
            if "\\done\\" in i.lower():
                self.done_bucket["done"].append(i)

        for tag_folder in tag_folders:
            self.done_bucket["downloaded"] += self.get_all_files(tag_folder, ["mp4", "ts"]) 

    def get_all_files(self, root, extention):
        fileList=[]
        for path, _, files in os.walk(root):
            for name in files:
                name = os.path.join(path, name)
                if name[name.rfind(".")+1:].lower() in extention:
                    fileList.append(name)
        return fileList
    
    def check_match(self, match, search_term):
        for x in self.done_bucket["done"] + self.done_bucket["downloaded"]:
            if match.lower() in x.lower():
                return True
        return False

    def post(self, request):
        file_path = request.data.get('file_path', '') 
        open_folder = request.data.get('open', False) 
        if file_path:
            if open_folder:
                os.system('start %windir%\explorer.exe /select, "{}"'.format(file_path.replace("/", "\\")))
                return Response({
                    "Status": "Success"
                })
            
            new_dir = os.path.join(os.path.dirname(file_path), "Done")
            basename = os.path.basename(file_path)
            if not os.path.exists(new_dir):
                os.makedirs(new_dir)
            
            shutil.move(file_path, os.path.join(new_dir, basename))

            return Response({
                    "status": "success"
                })

    def get(self, request):
        try:
            user_data_object = UserLevelData.objects.latest('websrc_dir')
        except UserLevelData.DoesNotExist:
            user_data_object = UserLevelData()

        key_dir = request.GET.get('key', False)

        if key_dir:
            if os.path.exists(os.path.join(user_data_object.websrc_dir, key_dir, "done")):
                done_count = len(list(os.listdir(os.path.join(user_data_object.websrc_dir, key_dir, "done"))))
            else:
                done_count = 0

            index = int(request.GET.get('index', 0))
            reverse = request.GET.get('reverse', "false").lower() == "true"
            scr_pending = list(os.listdir(os.path.join(user_data_object.websrc_dir, key_dir)))
            scr_pending = [x for x in scr_pending if x.lower()!="done"]

            if reverse:
                scr_pending = scr_pending[::-1]
            total_count = len(scr_pending)
            poster_number = index if index>=0 else total_count-index

            try:
                release_date = datetime.datetime.strptime(apply_regex(r"([\d]{4}-[\d]{2}-[\d]{2})", scr_pending[index]), "%Y-%m-%d").date().strftime("%d %B %Y")
            except:
                release_date = ""

            movie_id = apply_regex(r"([a-zA-Z]{3,5}-\d{3,4})", scr_pending[index])
            is_duplicate = self.check_match(movie_id, key_dir)
            return Response({
                "title": os.path.splitext(scr_pending[index])[0],
                "movie_id": movie_id,
                "release_date": release_date,
                "count": f"Poster No {poster_number}: {done_count} Done, and {total_count} Pending - {round((done_count)*100/(total_count + done_count), 2)} "
                            f"% {' - Possible Duplicate' if is_duplicate else ''}",
                "video": self.external_sites.get("j_vid", "").replace("{key}", movie_id),
                "sub": self.external_sites.get("j_sub", "").replace("{key}", movie_id),
                "trailer": self.external_sites.get("j_trailer", "").replace("{key}", movie_id),
                "file_path": os.path.join(user_data_object.websrc_dir, key_dir, scr_pending[index]),
                "is_duplicate": is_duplicate,
                "url": convert_url(os.path.join(user_data_object.websrc_dir, key_dir, scr_pending[index]).replace("\\","/"))
            })

        else:
            dirs = list(os.listdir(user_data_object.websrc_dir))
            results = []
            for dir in dirs:
                if os.path.exists(os.path.join(user_data_object.websrc_dir, dir, "done")):
                    done_count = len(list(os.listdir(os.path.join(user_data_object.websrc_dir, dir, "done"))))
                else:
                    done_count = 0

                try:
                    star_object = Star.objects.get(name=dir.lower())
                    star_img = star_object.poster.url
                except:
                    star_img = "/static/images/no-profile-pic.jpg"

                results.append({
                    "title": dir,
                    "pending": len([x for x in list(os.listdir(os.path.join(user_data_object.websrc_dir, dir))) if x.lower()!="done"]),
                    "done" : done_count,
                    "img" : star_img
                })
                
            return Response({
                    "dirs": results
                })
        
class GetWebScrDataList(generics.GenericAPIView):

    def __init__(self):
        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
            self.external_sites = user_data_object.external_websites
            all_thumbs_files = self.get_all_files(user_data_object.thumbnails_dir, ["jpg", "jpeg", "png"])
            tag_folders = user_data_object.tag_dirs
        except UserLevelData.DoesNotExist:
            self.external_sites = {}
            all_thumbs_files = []
            tag_folders = {}
            
        self.done_bucket = defaultdict(list)
        for i in all_thumbs_files:
            if "\\done\\" in i.lower():
                self.done_bucket["done"].append(i)

        for tag_folder in tag_folders:
            self.done_bucket["downloaded"] += self.get_all_files(tag_folder, ["mp4", "ts"]) 

    def check_match(self, match, search_term):
        for x in self.done_bucket["done"] + self.done_bucket["downloaded"]:
            if match.lower() in x.lower():
                return True
        return False
    
    def get_all_files(self, root, extention):
        fileList=[]
        for path, _, files in os.walk(root):
            for name in files:
                name = os.path.join(path, name)
                if name[name.rfind(".")+1:].lower() in extention:
                    fileList.append(name)
        return fileList
    
    def get(self, request):
        try:
            user_data_object = UserLevelData.objects.latest('websrc_dir')
        except UserLevelData.DoesNotExist:
            user_data_object = UserLevelData()

        key_dir = request.GET.get('key', False)
        limit = int(request.GET.get('limit', 0))
        page_no = int(request.GET.get('page_no', 1))
        response = {}

        results = []
        if key_dir:
            if os.path.exists(os.path.join(user_data_object.websrc_dir, key_dir, "done")):
                done_count = len(list(os.listdir(os.path.join(user_data_object.websrc_dir, key_dir, "done"))))
            else:
                done_count = 0

            scr_data = list(os.listdir(os.path.join(user_data_object.websrc_dir, key_dir)))
            scr_data = [x for x in scr_data if x.lower()!="done"][::-1]
            total_count = len(scr_data)
            summary = f"{done_count} Done and {total_count} Pending - {round((done_count)*100/(total_count + done_count), 2)} %"

            if limit > 0:
                start = (page_no - 1) * limit
                end = start + limit
                paginated_data = scr_data[start:end]
            else:
                paginated_data = scr_data

            for poster_number, scr_pending in enumerate(paginated_data, start=(page_no - 1) * limit + 1 if limit > 0 else 1):
                try:
                    release_date = datetime.datetime.strptime(apply_regex(r"([\d]{4}-[\d]{2}-[\d]{2})", scr_pending), "%Y-%m-%d").date().strftime("%d %B %Y")
                except:
                    release_date = ""

                movie_id = apply_regex(r"([a-zA-Z]{3,5}-\d{3,4})", scr_pending)
                is_duplicate = self.check_match(movie_id, key_dir)

                results.append({
                    "title": os.path.splitext(scr_pending)[0],
                    "movie_id": movie_id,
                    "release_date": release_date,
                    "count": poster_number,
                    "video": self.external_sites.get("j_vid", "").replace("{key}", movie_id),
                    "sub": self.external_sites.get("j_sub", "").replace("{key}", movie_id),
                    "trailer": self.external_sites.get("j_trailer", "").replace("{key}", movie_id),
                    "file_path": os.path.join(user_data_object.websrc_dir, key_dir, scr_pending),
                    "is_duplicate": is_duplicate,
                    "url": convert_url(os.path.join(user_data_object.websrc_dir, key_dir, scr_pending).replace("\\","/"))
                })

        response["results"] = results
        response["summary"] = summary
        response["done_count"] = done_count
        response["total_count"] = total_count
        response["has_more"] = (page_no * limit) < total_count if limit > 0 else False

        return JsonResponse(response)

class GetDebridDetails(generics.GenericAPIView):
    

    def __init__(self):
        self.VIDEO_EXTENSIONS = {".mp4", ".mkv", ".ts", ".avi"}
        self.APIHeaders = {"Authorization": f"Bearer {settings.DEBRID_API_KEY}"}
        self.BASE_URL = "https://api.real-debrid.com/rest/1.0"


    def is_debrid_link(self, url):
        hostname = urlparse(url).hostname or ""
        title, extention, error = "", "", ""
        if not re.match(r".*\.download\.real-debrid\.com$", hostname):
            url, error = unrestrict_link(url)

        if url:    
            parsed = urlparse(url)
            title = os.path.splitext(unquote(parsed.path.split("/")[-1]).split("/")[-1])[0]
            extention = os.path.splitext(unquote(parsed.path.split("/")[-1]).split("/")[-1])[1].replace(".", "")

        return url, title, extention, error
    
    def get_movie_id(self, key):
        matches = re.findall(r"([a-zA-Z]{3,5}-\d{3,4})", key)
        if matches:
            return matches[0]

    def get_torrent_info(self, torrent_id):
        try:
            r = requests.get(
                f"{self.BASE_URL}/torrents/info/{torrent_id}",
                headers=self.APIHeaders,
                timeout=15,
            )
            r.raise_for_status()
            return r.json()
        except requests.RequestException as e:
            return {}

    def add_magnet(self, magnet):
        try:
            r = requests.post(
                f"{self.BASE_URL}/torrents/addMagnet",
                headers=self.APIHeaders,
                data={"magnet": magnet},
                timeout=30,
            )
            r.raise_for_status()
            return r.json().get("id")
        except requests.RequestException as e:
            return None

    def select_video_files(self, torrent_id):

        time.sleep(2)  # Give RD a moment to index files after addMagnet
        info = self.get_torrent_info(torrent_id)
        files = info.get("files", [])

        if not files:
            file_ids = "all"
        else:
            video_ids = [
                str(f["id"])
                for f in files
                if any(f["path"].lower().endswith(ext) for ext in self.VIDEO_EXTENSIONS)
            ]
            if video_ids:
                file_ids = ",".join(video_ids)
            else:
                file_ids = "all"
        try:
            response = requests.post(
                f"{self.BASE_URL}/torrents/selectFiles/{torrent_id}",
                headers=self.APIHeaders,
                data={"files": file_ids},
                timeout=30
            )
            response.raise_for_status()
            return True
        except requests.RequestException as e:
            return False
    

    def get(self, request):
        debrid_url = request.GET.get("debridURL")
        if "magnet:?" in debrid_url:
            torrent_id = self.add_magnet(debrid_url)
            if torrent_id:
                link_found = self.select_video_files(torrent_id)
                if link_found:
                    info = self.get_torrent_info(torrent_id)
                    debrid_url = info.get("links")[0]

        if "pbtext:?" in debrid_url:
            out = StringIO()
            print ('find_bay "', debrid_url.replace("pbtext:?", ""))
            call_command('find_bay', key=debrid_url.replace("pbtext:?", ""), stdout=out)
            debrid_url = out.getvalue().strip()
            if not debrid_url:
                tpb_query = request.GET.get("debridURL","").replace("pbtext:?", "").split("(")[0].split("]")[-1].strip()
                return Response({
                        "error": "No Videos Found",
                        "debrid_link": settings.TPB_BASE + "/search/" + tpb_query + "/1/3/0",
                        "status":"Invalid URL",
                        "title": request.GET.get("debridURL","").replace("pbtext:?", ""),
                        "parent": "",
                    },
                    status=status.HTTP_502_BAD_GATEWAY
                )

        movie_id = self.get_movie_id(debrid_url)

        subtitle_url = ""
        if debrid_url == movie_id: 
            # Movie code entered
            out = StringIO()
            call_command('gator', movie_id=movie_id, subtitles="yes", stdout=out)
            gator_data = json.loads(out.getvalue().strip())

            if not gator_data:
                return Response({
                    "error" : "Invalid URL"
                })

            debrid_url = gator_data.get("download_link")
            subtitle_url = gator_data.get("subs")
            debrid_dl_link, title , extention, error = self.is_debrid_link(debrid_url)
            title = gator_data.get("title")
        else:
            debrid_dl_link, title, extention, error = self.is_debrid_link(debrid_url)

        if debrid_dl_link and is_valid_video_url(debrid_dl_link):
            debrid_dl_link = unquote(debrid_dl_link)
            video_width, video_height, video_duration, video_size = get_debrid_info(debrid_dl_link)

            debrid_ext_obj, created = DebridExternalVideos.objects.get_or_create(
                url = debrid_url,
                defaults = {
                    "id": shortuuid.ShortUUID().random(length=12),
                    "title": title,
                    "width": video_width,
                    "height": video_height,
                    "duration": video_duration,
                    "size": video_size,
                    "extention": extention,
                }
            )

            if not created:
                debrid_ext_obj.title = title
                debrid_ext_obj.width = video_width
                debrid_ext_obj.height = video_height
                debrid_ext_obj.duration = video_duration
                debrid_ext_obj.size = video_size
                debrid_ext_obj.extention = extention

            debrid_object = DebridVideo(
                id = shortuuid.ShortUUID().random(length=12),
                title = title,
                width = video_width,
                height = video_height,
                duration = video_duration,
                size = video_size,
                extention = extention,
            )

            serializer = DebridVideoSerializer(debrid_object)
            data = serializer.data
            data['url'] = debrid_dl_link
            if subtitle_url:
                debrid_ext_obj.subtitle = subtitle_url
                data['subtitle_url'] = subtitle_url
            qs = DebridVideo.objects.order_by('?')[:25]
            data["related_videos"] = DebridVideoSerializer(qs, many=True).data

            j_id = self.get_movie_id(title)
            if j_id:
                try:
                    user_data_object = UserLevelData.objects.latest('update_timestamp')
                    debrid_ext_obj.movie_id = j_id
                    data["movie_id"] = j_id
                    data["jt_data"] = {
                        "j_trailer": user_data_object.external_websites.get("j_trailer", "").replace("{key}", j_id),
                        "j_vid": user_data_object.external_websites.get("j_vid", "").replace("{key}", j_id),
                        "j_sub": user_data_object.external_websites.get("j_sub", "").replace("{key}", j_id),
                    }
                except UserLevelData.DoesNotExist:
                    pass

            data["debrid_ext_id"] = debrid_ext_obj.id
            data["progress"] = debrid_ext_obj.progress
            data["watch_time"] = debrid_ext_obj.watch_time
            data["favourite"] = debrid_ext_obj.favourite

            if not created:
                data["views"] = debrid_ext_obj.views

            if request.GET.get("originalSubtitleURL"):
                debrid_ext_obj.subtitle = request.GET.get("originalSubtitleURL")
    
            if request.GET.get("videoTitle"):
                debrid_ext_obj.title = request.GET.get("videoTitle")

            if request.GET.get("callbackID"):
                debrid_ext_obj.cb_id = request.GET.get("callbackID")

            debrid_ext_obj.last_viewed = timezone.now()
            debrid_ext_obj.views += 1

            debrid_ext_obj.save()
            return Response(data)

        else:
            if error == "Success":
                error = f"Format not supported - {extention.upper()}"

        return Response(
                {
                    "error": "Failed to Play URL",
                    "debrid_link": request.GET.get("debridURL"),
                    "status": error if error else "Invalid URL",
                    "title": "",
                    "parent": "",
                 },
                status=status.HTTP_502_BAD_GATEWAY
            )
    

class DeleteRealDebrid(generics.GenericAPIView):
    def post(self, request):
        debrid_ids = request.data.get("debrid_id")
        for debrid_id in debrid_ids.split(","):
            delete_debrid_file(debrid_id.strip())

        return Response({
            "debrid_ids": debrid_ids
        })

class ListRealDebrid(generics.GenericAPIView):

    def filter_records(self, t, view_mode):
        is_downloaded = t.get("status") == "downloaded"

        if view_mode == "all":
            return is_downloaded
        if not is_downloaded:
            return True
        torrent_status = self.get_status(t)
        file_count = len(t.get("links", []))

        x =  torrent_status != "imported" and file_count > 1
        return x

    def get_status(self, data):
        status = ""
        for debrid_file in DebridFiles.objects.filter(hash=data["hash"]):
            status = "pending"
            if debrid_file.is_imported:
                status = "imported"
                break

        return status


    def get(self, request):

        url = "https://api.real-debrid.com/rest/1.0/torrents"
        headers = {
            "Authorization": f"Bearer {settings.DEBRID_API_KEY}"
        }

        limit = int(request.GET.get("limit", 50))
        page_no = int(request.GET.get("page_no", 1))
        view_mode = request.GET.get("view", "")

        # Fetch all records from Real Debrid in pages until we have enough filtered results
        all_filtered = []
        rd_page = 1
        rd_page_size = 100  # max allowed by Real Debrid API

        while True:
            params = {
                "limit": rd_page_size,
                "page": rd_page
            }
            results = requests.get(url, headers=headers, params=params)
            if results.status_code != 200:
                break
                # return Response({"status": "done"})

            batch = results.json()
            if not batch:
                break

            for t in batch:
                if self.filter_records(t, view_mode):
                    all_filtered.append({
                        "id": t["id"],
                        "filename": DebridFiles.objects.filter(hash=t["hash"]).values_list('title', flat=True).first() or t["filename"],
                        "bytes": round(int(t["bytes"])/float(1048576), 3),
                        "files": len(t.get("links", [])) if t.get("status") == "downloaded" else 0,
                        "debrid_status": t["status"].title(),
                        "hash": t["hash"],
                        "progress": t.get("progress"),
                        "videos": DebridVideo.objects.filter(parent__hash=t["hash"]).count(),
                        "status": self.get_status(t)
                    })

            # Stop early if we already have enough records for the requested page
            if len(all_filtered) >= page_no * limit:
                break

            # If Real Debrid returned fewer records than requested, we've hit the end
            if len(batch) < rd_page_size:
                break

            rd_page += 1

        # print (all_filtered, "all_filtered")
        # Slice the correct page from filtered results
        start = (page_no - 1) * limit
        end = start + limit
        return Response({
            "results": all_filtered[start:end],
            "has_more": len(all_filtered) > end
        })

class DebridFilesImportAPIView(generics.GenericAPIView):

    def post(self, request):
        debrid_ids = request.data.get("debrid_id")
        import_all = request.data.get("import_all")
        task = import_debrid_videos.delay(debrid_ids, import_all)
        if import_all:
            DebridFiles.objects.filter(is_imported=False).update(task_id=task.id)
        else:
            DebridFiles.objects.filter(debrid_id__in=debrid_ids.split(",")).update(task_id=task.id)
            
        return JsonResponse({'task_id': task.id})

class DebridFilesCreateAPIView(generics.ListCreateAPIView):
    queryset = DebridFiles.objects.all()
    serializer_class = DebridFilesSerializer

    debrid_api_headers = {
            "Authorization": f"Bearer {settings.DEBRID_API_KEY}"
        }

    def check_expired(self, instance):
        # print (instance.get("hash"))
        # debrid_file = DebridFiles.all_objects.get(hash = instance.get("hash"))
        # print (debrid_file)
        # print (debrid_file.expired)
        # debrid_file = DebridFiles.all_objects.get(hash=instance.get("hash"), expired=True)
        # print (debrid_file)
        # quit()

        try:
            debrid_file = DebridFiles.all_objects.get(hash = instance.get("hash"), expired = True)
        except DebridFiles.DoesNotExist:
            return False
        
            
        all_videos = DebridVideo.all_objects.filter(parent=debrid_file)
        api_url = f"{settings.DEBRID_API}/torrents/info/{instance.get('debrid_id')}"
        response = requests.get(
            api_url,
            headers=self.debrid_api_headers
        )
 
        if response.status_code != 200:
            return False
        
        data = response.json()
        video_files = data.get("files", [])
        links = data.get("links", [])
        selected_files = [f for f in video_files if f.get("selected") == 1]

        for video_file, link in zip(selected_files, links):
            debrid_filepath = video_file.get("path")
            
            try:
                video_obj = all_videos.get(debrid_filepath = debrid_filepath)
                video_obj.expired = False
                video_obj.debrid_link = link
                video_obj.save()
            except DebridVideo.DoesNotExist:
                print ("NF", debrid_filepath)
                pass
        
        debrid_file.expired = False
        debrid_file.save()
        return debrid_file


    def get_queryset(self, *args, **kwargs):
        qs = super().get_queryset(*args, **kwargs)
        qs = qs.search(self.request.GET)
        return qs
    
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        existing = self.check_expired(serializer.validated_data)

        if existing:
            return Response(DebridFilesSerializer(existing).data, status=status.HTTP_200_OK)
        
        id = shortuuid.ShortUUID().random(length=8)
        serializer.save(id=id)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    # def perform_create(self, serializer):
    #     id = shortuuid.ShortUUID().random(length=8)
    #     serializer.save(id=id)

class DebridFilesDeleteAPIView(generics.GenericAPIView):
    def post(self, request):
        debrid_ids = request.data.get("debrid_id")
        debrid_ids = debrid_ids.split(",")
        _, deleted_details = DebridFiles.objects.filter(debrid_id__in=debrid_ids).delete()

        return Response({
            "deleted_files": deleted_details.get('backend.DebridFiles', 0),
            "deleted_videos": deleted_details.get('backend.DebridVideo', 0),
        })


def check_status(request, task_id):
    result = AsyncResult(task_id)
    if result.state == "FAILURE":
        response = {
            "status": result.state,
            "error": str(result.result)
        }

    elif result.state == "SUCCESS":
        response = {
            "status": result.state,
            "result": result.result
        }

    else:
        response = {
            "status": result.state
        }

    return JsonResponse(response)

class OpenPlayerDebridView(generics.GenericAPIView):

    def download_subtitle(self, subs_url):
        response = requests.get(subs_url)
        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=".srt")
        tmp.write(response.content)
        tmp.close()
        return tmp.name

    def get(self, request):
        video_url = request.GET.get("url")
        player = request.GET.get("player", "pot")
        subs = "" if (s := request.GET.get("subs", "")) == "null" else s
        debrid_link = request.GET.get("debrid_link", "")

        if debrid_link:
            video_url, _ = unrestrict_link(debrid_link)

        if video_url:
            if player == "pot":
                cmd = [settings.POT_PLAYER_PATH, video_url]
                if subs:
                    sub_path = self.download_subtitle(subs)
                    cmd += ["/sub", sub_path]
            else:
                cmd = [settings.VLC_PLAYER_PATH, video_url]
                if subs:
                    sub_path = self.download_subtitle(subs)
                    cmd += ["--sub-file", sub_path]

            _ = subprocess.Popen(cmd)
            return Response({"Status": "Success"})
        else:
            return Response({"url": video_url})

class GetGatorView(generics.GenericAPIView):
    def get(self, request):
        movie_id = request.GET.get('movie_id')
        subs = request.GET.get('subs')

        if not movie_id:
            return JsonResponse({'error': 'movie_id is required'}, status=400)

        out = StringIO()
        if subs:
            call_command('gator', movie_id=movie_id, stdout=out)
        else:
            call_command('gator', movie_id=movie_id, subtitles="yes", stdout=out)

        gator_data = json.loads(out.getvalue().strip())
        if subs:
            gator_data["subs"] = subs

        if not gator_data:
            return JsonResponse({'error': 'No link found'}, status=404)

        return JsonResponse(gator_data)

class DebridFilesUpdateAPIView(generics.UpdateAPIView):
    queryset = DebridFiles.objects.all()
    serializer_class = DebridFilesSerializer
    lookup_field = "pk"

    def perform_update(self, serializer):
        return super().perform_update(serializer)

class GetSubtitlesView(generics.GenericAPIView):
    def get(self, request):
        url = request.GET.get('url')
        if not url:
            return HttpResponse("Missing URL", status=400)
        try:
            response = requests.get(url)
            return HttpResponse(response.text, content_type="text/plain")
        except Exception as e:
            return HttpResponse(str(e), status=500)

class DownloadSubtitlesView(generics.GenericAPIView):
    def post(self, request):
        movie_id = request.data.get("movie_id")
        if not movie_id:
            return JsonResponse({'error': 'movie_id is required'}, status=400)

        out = StringIO()
        call_command('save_subs', movie_id=movie_id, stdout=out)

        results = json.loads(out.getvalue().strip())

        if not results:
            return JsonResponse({'error': 'No subs found'}, status=404)

        return JsonResponse(results, safe=False)


class DebridFilesImportedReUploadAPIView(generics.GenericAPIView):
    def post(self, request):
        debrid_id = request.data.get("debrid_id")
        debrid_hash = request.data.get("debrid_hash")

        try:
            debrid_file = DebridFiles.all_objects.get(hash = debrid_hash)
            wanted_paths = set(v.debrid_filepath for v in debrid_file.videos.all())
        except DebridFiles.DoesNotExist:
            wanted_paths = []

        if debrid_file:
            new_id, response = perform_reupload(debrid_id, debrid_hash, wanted_paths)
            debrid_file.debrid_id = new_id
            debrid_file.expired = True
            debrid_file.save()
            debrid_file.videos.all().update(expired=True)

            results = {
                "success": response == "204"
            }
        else:
            results = {
                "failed": "No debrid file found"
            } 

        return JsonResponse(results)


class DebridFilesReUploadAPIView(generics.GenericAPIView):

    def post(self, request):
        debrid_id = request.data.get("debrid_id")
        debrid_hash = request.data.get("debrid_hash")

        try:
            debrid_file = DebridFiles.all_objects.get(hash = debrid_hash, expired = True)
            debrid_videos = DebridVideo.all_objects.filter(parent = debrid_file)
            wanted_paths = set(v.debrid_filepath for v in debrid_videos)
        except DebridFiles.DoesNotExist:
            wanted_paths = []

        new_id, response = perform_reupload(debrid_id, debrid_hash, wanted_paths)

        results = {
            "success": response == "204"
        }

        return JsonResponse(results)
