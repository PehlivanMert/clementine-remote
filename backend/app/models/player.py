from typing import Optional, Dict, Any
from pydantic import BaseModel, Field


class TrackMetadata(BaseModel):
    id: Optional[str] = None
    unique_id: Optional[str] = None
    index: int = 0
    title: str = ""
    artist: str = ""
    album: str = ""
    albumartist: Optional[str] = ""
    track: Optional[int] = 0
    disc: Optional[int] = 0
    length: int = 0  # seconds
    pretty_length: str = "0:00"
    year: Optional[str] = ""
    genre: Optional[str] = ""
    is_local: bool = True
    filename: Optional[str] = ""
    url: Optional[str] = ""
    has_art: bool = False
    art_url: Optional[str] = None
    audio_format: Optional[str] = None
    bit_depth: Optional[int] = None
    sample_rate: Optional[int] = None
    bit_rate: Optional[int] = None
    is_hi_res: bool = False
    user_favorite: bool = False
    user_rating: Optional[int] = None
    play_count: Optional[int] = None
    server_type: Optional[str] = None
    album_id: Optional[str] = None
    context_playlist_id: Optional[str] = None


class PlayerStatus(BaseModel):
    state: str = "Idle"  # "Playing", "Paused", "Stopped", "Idle"
    current_track: Optional[TrackMetadata] = None
    position: float = 0.0  # seconds
    duration: int = 0  # seconds
    volume: int = 100  # 0 to 100
    repeat_mode: int = 0  # 0: Off, 1: One, 3: All
    repeat_label: str = "none"  # "none", "one", "all"
    shuffle_mode: int = 0  # 0: Off, 1: On
    shuffle: bool = False
    feishin_connected: bool = False
    feishin_version: str = ""
    radio_active: bool = False
    accent_color: Optional[Dict[str, Any]] = None
    confirm_queue_changes: bool = True


class VolumeCommand(BaseModel):
    volume: int


class SeekCommand(BaseModel):
    position: float


class ShuffleCommand(BaseModel):
    mode: Optional[int] = None


class RepeatCommand(BaseModel):
    mode: Optional[int] = None


class FavoriteCommand(BaseModel):
    favorite: bool
    id: Optional[str] = None


class RatingCommand(BaseModel):
    rating: int  # 0..5
    id: Optional[str] = None


class TrackRadioCommand(BaseModel):
    id: Optional[str] = None
    play_type: str = "now"


class SleepTimerRequest(BaseModel):
    duration_minutes: Optional[int] = Field(default=None, ge=0)
    duration_seconds: Optional[int] = Field(default=None, ge=0)
    end_of_track: bool = False
