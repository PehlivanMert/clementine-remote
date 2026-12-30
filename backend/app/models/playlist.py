from typing import Optional, List
from pydantic import BaseModel


class PlaylistInfo(BaseModel):
    id: str
    name: str
    song_count: int = 0
    duration: int = 0  # seconds
    pretty_duration: str = "0:00"
    has_art: bool = False
    art_url: Optional[str] = None


class AlbumCard(BaseModel):
    id: str
    name: str
    artist: str = ""
    song_count: int = 0
    duration: int = 0  # seconds
    year: Optional[str] = None
    has_art: bool = False
    art_url: Optional[str] = None


class RadioStation(BaseModel):
    id: str
    name: str
    homepage_url: Optional[str] = None
    has_art: bool = False
    art_url: Optional[str] = None


class QueueItem(BaseModel):
    id: str
    unique_id: str
    index: int = 0
    title: str = ""
    artist: str = ""
    album: str = ""
    length: int = 0  # seconds
    pretty_length: str = "0:00"
    has_art: bool = False
    art_url: Optional[str] = None
    is_current: bool = False


class QueueState(BaseModel):
    current_unique_id: Optional[str] = None
    items: List[QueueItem] = []


class PlayByIdRequest(BaseModel):
    id: str
    play_type: str = "now"  # now | next | last | shuffle | nextShuffle | lastShuffle


class PlayRadioRequest(BaseModel):
    id: str


class AddToPlaylistRequest(BaseModel):
    playlist_id: str
    song_id: str


class QueueJumpRequest(BaseModel):
    unique_id: str


class QueueRemoveRequest(BaseModel):
    unique_id: str


class QueueReorderRequest(BaseModel):
    unique_id: str
    target_unique_id: str
    edge: str = "top"  # "top" | "bottom"
