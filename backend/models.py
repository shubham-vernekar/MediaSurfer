from django.db import models
from django.utils import timezone
from django.contrib.postgres.indexes import GinIndex
from django.contrib.postgres.search import SearchVectorField
from django.db.models import Q, F, ExpressionWrapper, BooleanField
from django.core.exceptions import FieldError, ValidationError
from django.db.models import Sum
from django.db.models import Manager as DefaultManager
import shortuuid
import re

def upload_category_poster(instance, filename):
    return f'MediaSurf/media/categorydata/{instance.id}/{instance.id}_banner.jpg'


class Series(models.Model):
    ''' Model to store Series '''
    id = models.CharField(max_length=15, primary_key=True)
    name = models.CharField(max_length=512, unique=True)
    added = models.DateTimeField(default=timezone.now)
    videos = models.IntegerField(default=0, blank=True, null=True)
    views = models.IntegerField(default=0, blank=True, null=True)
    created = models.DateTimeField(blank=True, null=True)
    updated = models.DateTimeField(blank=True, null=True)
    cast = models.CharField(max_length=512, default="", blank=True, null=True)
    categories = models.CharField(max_length=512, default="", blank=True, null=True)

    def __str__(self):
        return self.name


class Navbar(models.Model):
    ''' Store navbar elements '''
    text = models.CharField(max_length=64, unique=True)
    url = models.CharField(max_length=4000)
    open_tab = models.BooleanField(default=False)
    weight = models.FloatField(default=0, blank=True, null=True)

    def __str__(self):
        return self.text


class Category(models.Model):
    ''' Model to store genre details '''
    id = models.CharField(max_length=15, primary_key=True)
    title = models.CharField(max_length=64, unique=True)
    poster = models.ImageField(
        upload_to=upload_category_poster, blank=True, null=True)
    views = models.IntegerField(default=0, blank=True, null=True)
    videos = models.IntegerField(default=0, blank=True, null=True)
    added = models.DateTimeField(default=timezone.now)
    favourite = models.BooleanField(default=False)
    search_vector = SearchVectorField(null=True)

    class Meta:
        indexes = [
            GinIndex(fields=["search_vector"]),
        ]

    def __str__(self):
        return self.title


class DashboardHistory(models.Model):
    ''' Model to store history of random videos shown on dashboard '''
    time = models.DateTimeField(default=timezone.now)
    recommended_videos = models.CharField(
        max_length=1024, blank=True, null=True)
    new_videos = models.CharField(max_length=1024, blank=True, null=True)
    favorite_videos = models.CharField(max_length=1024, blank=True, null=True)

    def __str__(self):
        return self.time.strftime("%m/%d/%Y, %H:%M:%S")


class UserLevelData(models.Model):
    ''' Model to store site level data '''
    pending_videos = models.IntegerField(default=0, blank=True, null=True)
    unsupported_videos = models.IntegerField(default=0, blank=True, null=True)
    update_timestamp = models.DateTimeField(default=timezone.now)
    scan_timestamp = models.DateTimeField(blank=True, null=True)
    volume_level = models.FloatField(blank=True, null=True)
    websrc_dir = models.CharField(max_length=1024, blank=True, null=True)
    scanning = models.BooleanField(default=False)
    click_to_skip = models.BooleanField(default=False)
    external_websites = models.JSONField(default=dict, blank=True)
    thumbnails_dir = models.CharField(max_length=1024, blank=True, null=True)
    tag_dirs = models.JSONField(default=dict, blank=True)

    def __str__(self):
        return self.update_timestamp.strftime("%m/%d/%Y, %H:%M:%S")


class DebridFilesVideoQuerySet(models.QuerySet):
    def search(self, parameters):
        query = parameters.get("query", "").lower() 
        sort_by = parameters.get("sort_by", None)
        filter_val = parameters.get("filter", "").lower() 

        favourite = {"favourites": True, "not favourites": False}.get(filter_val)

        qs = self.order_by('-added')

        if not (query or favourite or sort_by or filter_val):
            favourites_qs = qs.filter(favourite=True, is_imported=True).order_by('?')
            rest_qs = qs.filter(favourite=False, is_imported=True).order_by('-added')
            to_import = qs.filter(is_imported=False).order_by('-added')
            return list(to_import) + list(favourites_qs) + list(rest_qs)
        
        if query:
            query = re.sub(r"[\W_]", " ", query)
            query = re.sub(r"\s+", " ", query).strip()
            qs = qs.filter(Q(search_text__icontains=query))


        if favourite is not None:
            try:
                qs = qs.filter(Q(favourite=favourite))
            except ValidationError:
                qs = self.none()

        if sort_by:
            
            if sort_by in ("?", "-?"):
                qs = qs.order_by("?")
            elif sort_by in ("views", "-views"):
                qs = qs.annotate(total_views=Sum('videos__views'))
                direction = F('total_views').desc(nulls_last=True) if sort_by.startswith('-') else F('total_views').asc(nulls_last=True)
                qs = qs.order_by(direction)
            else:
                try:
                    if sort_by.startswith('-'):
                        qs = qs.order_by(F(sort_by[1:]).desc(nulls_last=True))
                    else:
                        qs = qs.order_by(F(sort_by).asc(nulls_last=True))
                except (FieldError):
                    qs = self.none()

        return qs


class DebridFilesVideoManager(models.Manager):
    def get_queryset(self, *args, **kwargs):
        return DebridFilesVideoQuerySet(self.model, using=self._db).filter(expired=False)

    def search(self, query):
        return self.get_queryset().search(query)


class DebridFiles(models.Model):

    id = models.CharField(max_length=15, primary_key=True)
    added = models.DateTimeField(default=timezone.now)
    debrid_id = models.CharField(max_length=20)
    title = models.CharField(max_length=1024)
    hash = models.CharField(max_length=40)
    size = models.FloatField(blank=True, null=True)
    status = models.CharField(max_length=15)
    is_imported = models.BooleanField(default=False, blank=True, null=True)
    import_timestamp = models.DateTimeField(blank=True, null=True)
    files = models.IntegerField(blank=True, null=True)
    importing = models.BooleanField(default=False)
    task_id = models.CharField(max_length=40, blank=True, null=True)
    search_text = models.CharField(max_length=4096, blank=True, null=True)
    in_debrid = models.BooleanField(default=True)
    favourite = models.BooleanField(default=False)
    expired = models.BooleanField(default=False)

    objects = DebridFilesVideoManager()
    all_objects = DefaultManager()

    def __str__(self):
        return self.title
    
    
    def save(self, *args, **kwargs):
        self.search_text = re.sub(r"[\W_]", " ", self.title.lower())
        self.search_text = re.sub(r"\s+", " ", self.search_text).strip()
        super().save(*args, **kwargs)
    
