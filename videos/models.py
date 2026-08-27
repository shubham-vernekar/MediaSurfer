from django.db import models
from django.utils import timezone
import json
import os
from django.db.models import Q, F, ExpressionWrapper, BooleanField
import datetime
from django.core.exceptions import FieldError, ValidationError
from django.db.models import Manager as DefaultManager
from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVectorField
from django.contrib.postgres.indexes import GinIndex
from backend.models import Series, UserLevelData, DebridFiles
from functools import reduce
import operator
from MediaSurfer.constants import CATEGORIES_EXCLUDE_LIST
import difflib
import urllib.parse
import re

def text2int (textnum, numwords={}):
    if not numwords:
        units = [
        "zero", "one", "two", "three", "four", "five", "six", "seven", "eight",
        "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen",
        "sixteen", "seventeen", "eighteen", "nineteen",
        ]

        tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]

        scales = ["hundred", "thousand", "million", "billion", "trillion"]

        numwords["and"] = (1, 0)
        for idx, word in enumerate(units):  numwords[word] = (1, idx)
        for idx, word in enumerate(tens):       numwords[word] = (1, idx * 10)
        for idx, word in enumerate(scales): numwords[word] = (10 ** (idx * 3 or 2), 0)

    ordinal_words = {'first':1, 'second':2, 'third':3, 'fifth':5, 'eighth':8, 'ninth':9, 'twelfth':12}
    ordinal_endings = [('ieth', 'y'), ('th', '')]

    textnum = textnum.replace('-', ' ')

    current = result = 0
    curstring = ""
    onnumber = False
    for word in textnum.split():
        if word in ordinal_words:
            scale, increment = (1, ordinal_words[word])
            current = current * scale + increment
            if scale > 100:
                result += current
                current = 0
            onnumber = True
        else:
            for ending, replacement in ordinal_endings:
                if word.endswith(ending):
                    word = "%s%s" % (word[:-len(ending)], replacement)

            if word not in numwords:
                if onnumber:
                    curstring += repr(result + current) + " "
                curstring += word + " "
                result = current = 0
                onnumber = False
            else:
                scale, increment = numwords[word]

                current = current * scale + increment
                if scale > 100:
                    result += current
                    current = 0
                onnumber = True

    if onnumber:
        curstring += repr(result + current)

    return curstring

def sort_related_videos(vids):
    episodes_found = []
    episodes_not_found = []
    for i in vids:
        episode_name = re.sub(r"\D", " ", text2int(i.title.lower()))
        episode_number = re.sub(r"\s+", " ", text2int(episode_name)).strip()
        if episode_number:
            episodes_found.append([int(episode_number.split(" ")[0]), i])
        else:
            episodes_not_found.append(i)
    
    episodes_found.sort(key=lambda x: x[0])
    episodes_found = [x[1] for x in episodes_found]
    return episodes_found + episodes_not_found

def convert_url(file_path):

    if file_path:
        portmap = {}
        try:
            portmap = json.load(open(os.path.join(os.path.dirname(
                os.path.abspath(__file__)), "portmap.json"), 'r'))
        except FileNotFoundError:
            return urllib.parse.quote(file_path).replace("\\","/").replace("#","%23")

        url_prefix = portmap.get(file_path[0], "")
        if url_prefix:
            x = urllib.parse.quote(file_path[3:]).replace("\\","/").replace("#","%23")
            file_path = f"{url_prefix}/{x}"

    return file_path

def query_special_tag(qs, order_by, query, limit, vids_to_exclude):
    ids_to_exclude = [x.id for x in vids_to_exclude]
    result = []

    for vid in qs.order_by(order_by):
        if vid.get_special_tag() in query and not vid.id in ids_to_exclude:
            result.append(vid)
        if len(result)>=limit:
            break

    return result

def get_cast_videos(qs, video, limit, order_by, vids_to_exclude):
    ids_to_exclude = [x.id for x in vids_to_exclude]
    cast = []

    if video.cast:
        cast = [x for x in video.cast.split(",") if x]

    if cast:
        return list(qs.filter(~Q(id__in = ids_to_exclude)).filter(reduce(operator.or_, (Q(cast__contains=x) for x in cast))).order_by(order_by)[:limit])
    else:
        return []

def get_categories_videos(qs, video, limit, order_by, vids_to_exclude):
    ids_to_exclude = [x.id for x in vids_to_exclude]
    categories = []

    if video.categories:
        categories = [x for x in video.categories.split(",") if x and not x in CATEGORIES_EXCLUDE_LIST]

    if categories:
        return list(qs.filter(~Q(id__in = ids_to_exclude)).filter(reduce(operator.or_, (Q(categories__contains=x) for x in categories))).order_by(order_by)[:limit])
    else:
        return []

class VideoQuerySet(models.QuerySet):
    def search(self, parameters):
        query = parameters.get("query", None)
        cast = parameters.get("cast", None)
        series = parameters.get("series", None)
        categories = parameters.get("categories", None)
        favourite = parameters.get("favourite", None)
        duration_max = parameters.get("duration_max", None)
        duration_min = parameters.get("duration_min", None)
        sort_by = parameters.get("sort_by", None)
        filter = parameters.get("filter", "").lower()

        qs = self.order_by('-created')

        if filter=="favourites":
            favourite = True

        if filter=="unverfied":
            qs = qs.filter(Q(verfied=False))

        if query:
            # Cast search
            # OR Operation - c:foo bar|abc xyz
            # AND Operation - c:foo bar,abc xyz
            if query.startswith('c:'):
                cast = query[2:]
                if "|" in query:
                    cast = cast.replace("|", ",")
                else:
                    cast = f"{cast}~"
                words = cast.split()
                cast = ", ".join(" ".join(pair) for pair in zip(words[::2], words[1::2]))
            elif query.startswith('"') and query.endswith('"'):
                qs = qs.filter(Q(title__icontains=query[1:-1]))
            else:
                # search_query = SearchQuery(query)
                # search_rank = SearchRank(F("search_vector"), search_query)
                # title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
                # qs = qs.annotate(rank=search_rank, starts_with=title_match).filter(Q(search_vector=search_query)|Q(search_text__icontains=query)).order_by("-rank").order_by('-starts_with')  
                
                search_query = SearchQuery(query)
                search_rank = SearchRank(F("search_vector"), search_query)
                title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
                search_text_filter = reduce(operator.and_, (Q(search_text__icontains=w) for w in query.split()))

                qs = (
                    qs.annotate(rank=search_rank, starts_with=title_match)
                    .filter(
                        Q(search_vector=search_query) |
                        Q(title__icontains=query) |
                        search_text_filter
                    )
                    .order_by('-starts_with', '-rank')
                )

        if cast:
            and_operation = cast[-1] == "~"
            if and_operation:
                cast = cast[:-1]

            cast = [x.strip() for x in cast.split(",") if x.strip()]
            cast_include, cast_exclude = [], []
            for i in cast:
                if i[0] == "|":
                    cast_exclude.append(i[1:])
                else:
                    cast_include.append(i)
            
            if and_operation:
                if cast_include:
                    qs = qs.filter(reduce(operator.and_, (Q(cast__icontains=x) for x in cast_include)))
                if cast_exclude:
                    qs = qs.filter(reduce(operator.and_, (~Q(cast__icontains=x) for x in cast_exclude)))
            else:
                if cast_include:
                    qs = qs.filter(reduce(operator.or_, (Q(cast__icontains=x) for x in cast_include)))
                if cast_exclude:
                    qs = qs.filter(reduce(operator.or_, (~Q(cast__icontains=x) for x in cast_exclude)))

        if categories:
            and_operation = categories[-1] == "~"
            if and_operation:
                categories = categories[:-1]

            categories = [x.strip() for x in categories.split(",") if x.strip()]
            categories_include, categories_exclude = [], []
            for i in categories:
                if i[0] == "|":
                    categories_exclude.append(i[1:])
                else:
                    categories_include.append(i)

            if and_operation:
                if categories_include:
                    qs = qs.filter(reduce(operator.and_, (Q(categories__icontains=x) for x in categories_include)))
                if categories_exclude:
                    qs = qs.filter(reduce(operator.and_, (~Q(categories__icontains=x) for x in categories_exclude)))
            else:
                if categories_include:
                    qs = qs.filter(reduce(operator.or_, (Q(categories__icontains=x) for x in categories_include)))
                if categories_exclude:
                    qs = qs.filter(reduce(operator.or_, (~Q(categories__icontains=x) for x in categories_exclude)))

        if series:
            qs = qs.filter(Q(series__id=series))
            return sort_related_videos(qs)

        if favourite is not None:
            try:
                qs = qs.filter(Q(favourite=favourite))
            except ValidationError:
                qs = self.none()

        if duration_max is not None:
            try:
                if int(duration_max)>1:
                    qs = qs.filter(duration__lte=datetime.timedelta(
                        seconds=int(duration_max)+1))
            except (ValueError, ValidationError):
                qs = self.none()

        if duration_min is not None:
            try:
                if int(duration_min)>1:
                    qs = qs.filter(duration__gte=datetime.timedelta(
                        seconds=int(duration_min)-1))
            except (ValueError, ValidationError):
                qs = self.none()

        if sort_by:
            if "last_viewed" in sort_by:
                qs = qs.filter(Q(progress__gte = 1) & Q(last_viewed__isnull = False))

            try:
                qs = qs.order_by(sort_by)
            except (FieldError):
                qs = self.none()

        if filter=="recommended":
            qs = [x for x in qs if x.get_special_tag()=="RECOMMENDED"]
        elif filter=="new":
            qs = [x for x in qs if x.get_special_tag()=="NEW"]

        return qs

    def get_related(self, parameters, master_video):
        limit = int(parameters.get("limit", 0))
        recommendation_type = parameters.get("type", None)
        exclude_ids = parameters.get("exclude", "").split(",")
        exclude_ids = [x for x in exclude_ids if x]
        exclude_ids.append(master_video)

        qs = self
        
        if recommendation_type == "watch next":

            if master_video.series:
                related_vids = list(qs.filter(Q(series__id=master_video.series.id)).order_by('title'))
            else:
                titles = list(qs.values_list('title', flat=True))
                relatives = difflib.get_close_matches(master_video.title, titles, n=6, cutoff=0.75)
                related_vids = list(qs.filter(Q(title__in = relatives)).order_by('title'))[:limit]
            
            related_vids = sort_related_videos(related_vids)

            for i in related_vids:
                if master_video in related_vids:
                    master_index = related_vids.index(master_video)
                    related_vids = related_vids[master_index+1:] + related_vids[:master_index] 
            
            if master_video.series:
                return related_vids

            if len(related_vids) < limit:
                related_vids += get_cast_videos(qs, master_video, limit - len(related_vids), "?", related_vids + exclude_ids)

            # if len(related_vids) < limit:
            #     related_vids += get_categories_videos(qs, master_video, limit - len(related_vids), "?", related_vids + exclude_ids)

            if len(related_vids) < limit:
                related_vids += query_special_tag(qs, "?", ["RECOMMENDED", "FAVOURITE"], limit - len(related_vids), related_vids + exclude_ids)

            return related_vids

        if recommendation_type == "similar":
            related_vids = get_categories_videos(qs, master_video, limit, "?", exclude_ids)

            if len(related_vids) < limit:
                related_vids += query_special_tag(qs, "?", ["RECOMMENDED", "FAVOURITE"], limit - len(related_vids), related_vids + exclude_ids)

            return related_vids

        return self.none()

    def get_recommendation(self, parameters):
        limit = int(parameters.get("limit", 0))
        recommendation_type = parameters.get("type", None)
        qs = self

        if recommendation_type == "banner":
            return qs.filter().order_by("?")[:limit]

        if recommendation_type == "discover":
            return qs.filter().order_by("?")[:limit]
        
        if recommendation_type == "continue":
            return qs.filter(Q(progress__gte = 1) & Q(last_viewed__isnull = False)).order_by("-last_viewed")[:limit]
        
        if recommendation_type == "recommended":
            return query_special_tag(qs, "?", ["RECOMMENDED"], limit, [])

        if recommendation_type == "new":
            return query_special_tag(qs, "?", ["NEW"], limit, [])

        if recommendation_type == "favourites":
            return query_special_tag(qs, "?", ["FAVOURITE"], limit, [])

        return qs
        

class VideoManager(models.Manager):
    def get_queryset(self, *args, **kwargs):
        return VideoQuerySet(self.model, using=self._db).filter(is_active=True)

    def search(self, query):
        return self.get_queryset().search(query)

    def get_recommendation(self, query):
        return self.get_queryset().get_recommendation(query)

    def get_related(self, query, master_video):
        return self.get_queryset().get_related(query, master_video)


class Video(models.Model):
    ''' Model to store video details '''
    id = models.CharField(max_length=15, primary_key=True)
    is_active = models.BooleanField(default=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    file_path = models.CharField(max_length=1024)
    title = models.CharField(max_length=2048)
    categories = models.CharField(
        max_length=1024, default="", blank=True, null=True)
    views = models.IntegerField(default=0, blank=True, null=True)
    cast = models.CharField(max_length=1024, default="", blank=True, null=True)
    favourite = models.BooleanField(default=False)
    description = models.CharField(max_length=2048, blank=True, null=True)
    duration = models.DurationField(blank=True, null=True)
    created = models.DateTimeField(blank=True, null=True)
    size = models.FloatField(blank=True, null=True)
    subtitle = models.CharField(max_length=1024, blank=True, null=True)
    poster = models.FileField(blank=True, null=True)
    preview = models.FileField(blank=True, null=True)
    preview_thumbnail = models.FileField(blank=True, null=True)
    retries = models.IntegerField(default=0)
    scrubber_sprite = models.FileField(blank=True, null=True)
    scrubber_vtt = models.FileField(blank=True, null=True)
    added = models.DateTimeField(default=timezone.now)
    width = models.IntegerField(blank=True, null=True)
    height = models.IntegerField(blank=True, null=True)
    movie_id = models.CharField(max_length=25, blank=True, null=True)
    search_text = models.CharField(max_length=4096, blank=True, null=True)
    reviewed = models.BooleanField(default=False)
    recommended = models.BooleanField(default=False)
    verfied = models.BooleanField(default=False)
    tags = models.CharField(max_length=1024, blank=True, null=True)
    series = models.ForeignKey(
        Series, on_delete=models.SET_NULL, related_name="episodes", blank=True, null=True)
    progress = models.IntegerField(default=0, blank=True, null=True)
    watch_time = models.IntegerField(default=0, blank=True, null=True)
    last_viewed = models.DateTimeField(blank=True, null=True)
    search_vector = SearchVectorField(null=True)

    class Meta:
        indexes = [
            GinIndex(fields=["search_vector"]),
        ]

    objects = VideoManager()
    all_objects = DefaultManager()

    def __str__(self):
        return self.title

    def delete(self, *args, **kwargs):
        self.is_active = False
        self.deleted_at = timezone.now()
        self.save()

    def restore(self):
        self.is_active = True
        self.deleted_at = None
        self.save()
    
    def get_video_url(self):
        return convert_url(self.file_path)

    def get_subtitle_url(self):
        return convert_url(self.subtitle)

    def get_preview_poster(self):
        if self.poster:
            return self.poster.url
        else:
            return self.preview_thumbnail.url

    def get_subtitle_badge(self):
        if self.subtitle or "subbed" in self.categories:
            return True
        return False

    def get_badge(self):
        if  self.width < self.height:
            return "VERTICAL"
        if "vr" in self.categories.lower().split(","):
            return "VR"
        if self.height > 2100 or self.width >3800:
            return "4K UHD"
        elif self.height > 1400 or self.width >2500:
            return "2K QHD"
        elif self.height > 1050 or self.width > 1900:
            return "HD"
        elif self.height > 700 or self.width > 1200:
            return "720P"
        elif self.height > 400 or self.width > 600:
            return "SD"
        elif self.height > 300 or self.width > 400:
            return "360P"
        else:
            return "240P"

    def get_special_tag(self):
        special_tag = ""

        if self.recommended:
            special_tag = "RECOMMENDED"

        if (timezone.now()-self.created).days <15:
            special_tag = "NEW"

        if self.progress:
            if self.progress > self.duration.seconds * 0.9 or self.watch_time > 600:
                special_tag = "WATCHED"
        
        if self.favourite:
            special_tag = "FAVOURITE"

        return special_tag

    def get_jt_data(self):
        try:
            user_data_object = UserLevelData.objects.latest('update_timestamp')
        except UserLevelData.DoesNotExist:
            return ""

        if self.movie_id and user_data_object.external_websites:
            return {
                "j_trailer": user_data_object.external_websites.get("j_trailer", "").replace("{key}", self.movie_id),
                "j_vid": user_data_object.external_websites.get("j_vid", "").replace("{key}", self.movie_id),
                "j_sub": user_data_object.external_websites.get("j_sub", "").replace("{key}", self.movie_id),
                "j_movie_id": self.movie_id,
            }
        else:
            return {}


class DebridVideoQuerySet(models.QuerySet):
    def search(self, parameters):
        query = parameters.get("query", "").lower() 
        parent = parameters.get("parent", None)
        favourite = parameters.get("favourite", None)
        hiRes = parameters.get("hires", None)
        sort_by = parameters.get("sort_by", None)
        filter = parameters.get("filter", "").lower() 
        qs = self.order_by('-added').order_by(F("last_viewed").desc(nulls_last=True))
        search_context = []

        query = re.sub(r"[\W_]", " ", query)
        query = re.sub(r"\s+", " ", query).strip()
        
        if filter=="favourites":
            favourite = True

        if filter=="hi-rez":
            hiRes = True   

        if query:
            search_context.append(query)
            if query.startswith('"') and query.endswith('"'):
                qs = qs.filter(Q(title__icontains=query[1:-1]))
            else:
                search_query = SearchQuery(query)
                search_rank = SearchRank(F("search_vector"), search_query)
                title_match = ExpressionWrapper(Q(title__istartswith=query), output_field=BooleanField())
                search_text_filter = reduce(operator.and_, (Q(search_text__icontains=w) for w in query.split()))

                qs = (
                    qs.annotate(rank=search_rank, starts_with=title_match)
                    .filter(
                        Q(search_vector=search_query) |
                        Q(title__icontains=query) |
                        search_text_filter
                    )
                    .order_by('-starts_with', '-rank')
                )

        if parent:
            qs = qs.filter(Q(parent__hash=parent))
            parent_obj = DebridFiles.objects.get(hash=parent)
            search_context.append(f"pack: {parent_obj.title}")

        if hiRes is not None:
            if hiRes:
                search_context.append("Only Hi-Res") 
            else:
                search_context.append("Excluding Hi-Res")
            try:
                qs = qs.filter(Q(height__gt=1400) | Q(width__gt=2500))
            except ValidationError:
                qs = self.none()

        if favourite is not None:
            if favourite:
                search_context.append("Only Favorites") 
            else:
                search_context.append("Excluding Favorites")
            try:
                qs = qs.filter(Q(favourite=favourite))
            except ValidationError:
                qs = self.none()

        if sort_by:
            search_context.append(f"Sort By {sort_by}")
            if sort_by in ("?", "-?"):
                qs = qs.order_by("?")
            else:
                try:
                    if sort_by.startswith('-'):
                        qs = qs.order_by(F(sort_by[1:]).desc(nulls_last=True))
                    else:
                        qs = qs.order_by(F(sort_by).asc(nulls_last=True))
                except (FieldError):
                    qs = self.none()

                if "last_viewed" in sort_by:
                    qs = qs.filter(Q(progress__gte = 1) & Q(last_viewed__isnull = False))

        qs._search_context = " ".join(search_context) 
        return qs
    
class DebridVideoManager(models.Manager):
    def get_queryset(self, *args, **kwargs):
        return DebridVideoQuerySet(self.model, using=self._db).filter(expired=False).filter(is_active=True)

    def search(self, query):
        return self.get_queryset().search(query)

class DebridVideo(models.Model):
    id = models.CharField(max_length=15, primary_key=True)
    is_active = models.BooleanField(default=True)
    deleted_at = models.DateTimeField(null=True, blank=True)
    download_url = models.CharField(max_length=1024, blank=True, null=True)
    unrestricted_at = models.DateTimeField(blank=True, null=True)
    title = models.CharField(max_length=2048)
    views = models.IntegerField(default=0, blank=True, null=True)
    expired = models.BooleanField(default=False)
    favourite = models.BooleanField(default=False)
    description = models.CharField(max_length=2048, blank=True, null=True)
    duration = models.DurationField(blank=True, null=True)
    size = models.FloatField(blank=True, null=True)
    subtitle = models.CharField(max_length=1024, blank=True, null=True)
    added = models.DateTimeField(default=timezone.now)
    width = models.IntegerField(blank=True, null=True)
    height = models.IntegerField(blank=True, null=True)
    movie_id = models.CharField(max_length=25, blank=True, null=True)
    search_text = models.CharField(max_length=4096, blank=True, null=True)
    recommended = models.BooleanField(default=False)
    tags = models.CharField(max_length=1024, blank=True, null=True)
    progress = models.IntegerField(default=0, blank=True, null=True)
    watch_time = models.IntegerField(default=0, blank=True, null=True)
    last_viewed = models.DateTimeField(blank=True, null=True)
    poster = models.FileField(blank=True, null=True)
    debrid_link = models.CharField(max_length=1024, blank=True, null=True)
    extention = models.CharField(max_length=10, blank=True, null=True)
    timeouts = models.IntegerField(default=0, blank=True, null=True)
    debrid_filepath = models.CharField(max_length=2048, blank=True, null=True)
    parent = models.ForeignKey(
        DebridFiles,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='videos'
    )

    search_vector = SearchVectorField(null=True)

    class Meta:
        indexes = [
            GinIndex(fields=["search_vector"]),
        ]


    objects = DebridVideoManager()
    all_objects = DefaultManager()

    def get_badge(self):
        if not (self.width or self.height):
            return "NA"
        if  self.width < self.height:
            return "VERTICAL"
        if self.height > 2100 or self.width >3800:
            return "4K UHD"
        elif self.height > 1400 or self.width >2500:
            return "2K QHD"
        elif self.height > 1050 or self.width > 1900:
            return "HD"
        elif self.height > 700 or self.width > 1200:
            return "720P"
        elif self.height > 400 or self.width > 600:
            return "SD"
        elif self.height > 300 or self.width > 400:
            return "360P"
        else:
            return "240P"

    def __str__(self):
        return self.title
    
    def get_poster(self):
        if self.poster:
            return self.poster.url
        else:
            return "/static/images/no-video-poster.png"
    
    def save(self, *args, **kwargs):
        parts = [self.title, self.parent.title]
        self.search_text = " ".join(filter(None, parts))
        self.search_text = re.sub(r"[\W_]", " ", self.search_text)
        self.search_text = re.sub(r"\s+", " ", self.search_text).strip().lower()
        super().save(*args, **kwargs)

    # def delete(self, *args, **kwargs):
    #     self.is_active = False
    #     self.deleted_at = timezone.now()
    #     self.save()


class DebridExternalVideosQuerySet(models.QuerySet):
    def search(self, parameters):
        query = parameters.get("query", "") or ""
        query = query.lower()
        favourite = parameters.get("favourite", None)
        hiRes = parameters.get("hires", None)
        sort_by = parameters.get("sort_by", None)
        filter = (parameters.get("filter", "") or "").lower()

        qs = self.order_by(F("last_viewed").desc(nulls_last=True), '-added')
        search_context = []

        query = re.sub(r"[\W_]", " ", query)
        query = re.sub(r"\s+", " ", query).strip()

        if filter == "favourites":
            favourite = True

        if filter == "hi-rez":
            hiRes = True

        if filter == "expired":
            qs = qs.filter(Q(expired=True))
            search_context.append("Only Expired")

        if query:
            search_context.append(query)
            search_text_filter = reduce(operator.and_, (Q(search_text__icontains=w) for w in query.split()))
            qs = qs.filter(Q(title__icontains=query) | search_text_filter)

        if hiRes is not None:
            if hiRes:
                search_context.append("Only Hi-Res")
            else:
                search_context.append("Excluding Hi-Res")
            try:
                qs = qs.filter(Q(height__gt=1400) | Q(width__gt=2500))
            except ValidationError:
                qs = self.none()

        if favourite is not None:
            if favourite:
                search_context.append("Only Favorites")
            else:
                search_context.append("Excluding Favorites")
            try:
                qs = qs.filter(Q(favourite=favourite))
            except ValidationError:
                qs = self.none()

        if sort_by:
            search_context.append(f"Sort By {sort_by}")
            if sort_by in ("?", "-?"):
                qs = qs.order_by("?")
            else:
                try:
                    if sort_by.startswith('-'):
                        qs = qs.order_by(F(sort_by[1:]).desc(nulls_last=True))
                    else:
                        qs = qs.order_by(F(sort_by).asc(nulls_last=True))
                except (FieldError):
                    qs = self.none()

        qs._search_context = " ".join(search_context)
        return qs


class DebridExternalVideosManager(models.Manager):
    def get_queryset(self, *args, **kwargs):
        return DebridExternalVideosQuerySet(self.model, using=self._db)

    def search(self, query):
        return self.get_queryset().search(query)


class DebridExternalVideos(models.Model):

    id = models.CharField(max_length=15, primary_key=True)
    added = models.DateTimeField(default=timezone.now)
    url = models.CharField(max_length=1024, blank=True, null=True, unique=True)
    title = models.CharField(max_length=2048)
    size = models.FloatField(blank=True, null=True)
    expired = models.BooleanField(default=False)
    movie_id = models.CharField(max_length=25, blank=True, null=True)
    progress = models.IntegerField(default=0, blank=True, null=True)
    watch_time = models.IntegerField(default=0, blank=True, null=True)
    extention = models.CharField(max_length=10, blank=True, null=True)
    subtitle = models.CharField(max_length=1024, blank=True, null=True)
    description = models.CharField(max_length=2048, blank=True, null=True)
    duration = models.DurationField(blank=True, null=True)
    width = models.IntegerField(blank=True, null=True)
    height = models.IntegerField(blank=True, null=True)
    views = models.IntegerField(default=0, blank=True, null=True)
    recommended = models.BooleanField(default=False)
    favourite = models.BooleanField(default=False)
    search_text = models.CharField(max_length=4096, blank=True, null=True)
    last_viewed = models.DateTimeField(blank=True, null=True)
    cb_id = models.CharField(max_length=32, blank=True, null=True)

    objects = DebridExternalVideosManager()

    def save(self, *args, **kwargs):
        parts = [self.title, self.description]
        self.search_text = " ".join(filter(None, parts))
        self.search_text = re.sub(r"[\W_]", " ", self.search_text)
        self.search_text = re.sub(r"\s+", " ", self.search_text).strip().lower()
        super().save(*args, **kwargs)

    def get_subtitle_badge(self):
        return bool(self.subtitle)

    def get_subtitle_url(self):
        return self.subtitle

    def get_special_tag(self):
        special_tag = ""

        if self.recommended:
            special_tag = "RECOMMENDED"

        if (timezone.now() - self.added).days < 15:
            special_tag = "NEW"

        if self.progress and self.duration:
            if self.progress > self.duration.seconds * 0.9 or (self.watch_time or 0) > 600:
                special_tag = "WATCHED"

        if self.favourite:
            special_tag = "FAVOURITE"

        return special_tag

    def get_badge(self):
        if not (self.width or self.height):
            return "NA"
        if  self.width < self.height:
            return "VERTICAL"
        if self.height > 2100 or self.width >3800:
            return "4K UHD"
        elif self.height > 1400 or self.width >2500:
            return "2K QHD"
        elif self.height > 1050 or self.width > 1900:
            return "HD"
        elif self.height > 700 or self.width > 1200:
            return "720P"
        elif self.height > 400 or self.width > 600:
            return "SD"
        elif self.height > 300 or self.width > 400:
            return "360P"
        else:
            return "240P"
    
    def __str__(self):
        return self.title