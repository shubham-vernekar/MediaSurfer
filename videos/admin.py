from django.contrib import admin
from .models import Video, DebridVideo, DebridExternalVideos

class VideoAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'is_active', 'duration', 'views', 'cast', 'categories', 'added')

    def get_queryset(self, request):
        return Video.all_objects.get_queryset()
    
class DebridVideoAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'expired', 'duration', 'views', 'added')

    def get_queryset(self, request):
        return DebridVideo.all_objects.get_queryset()

class DebridExternalVideosAdmin(admin.ModelAdmin):
    list_display = ('id', 'title', 'url', 'duration', 'views', 'added')


admin.site.register(Video, VideoAdmin) 
admin.site.register(DebridVideo, DebridVideoAdmin)
admin.site.register(DebridExternalVideos, DebridExternalVideosAdmin)
