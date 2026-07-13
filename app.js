(function () {
  const API_URL = 'https://api.deezer.com/search';
  const DEFAULT_QUERY = 'lofi';

  const scroll = document.getElementById('top-tracks-scroll');
  const searchForm = document.getElementById('search-form');
  const searchInput = document.getElementById('search-input');
  const sectionTitle = document.getElementById('top-tracks-title');
  const seeAll = document.getElementById('see-all');
  const titleEl = document.getElementById('track-title');
  const artistEl = document.getElementById('track-artist');
  const currentTimeEl = document.getElementById('current-time');
  const totalTimeEl = document.getElementById('total-time');
  const playBtn = document.getElementById('play-btn');
  const prevBtn = document.getElementById('prev-btn');
  const nextBtn = document.getElementById('next-btn');
  const playIcon = document.getElementById('play-icon');
  const pauseIcon = document.getElementById('pause-icon');
  const bar = document.getElementById('progress-bar');
  const fill = document.getElementById('progress-fill');

  const audio = new Audio();
  let songs = [];
  let currentIndex = 0;
  let playing = false;

  function deezerJsonp(url) {
    return new Promise((resolve, reject) => {
      const callbackName = 'deezerCallback_' + Date.now();
      const script = document.createElement('script');
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Deezer API timeout'));
      }, 10000);

      function cleanup() {
        window.clearTimeout(timeout);
        delete window[callbackName];
        script.remove();
      }

      window[callbackName] = (data) => {
        cleanup();
        resolve(data);
      };

      script.onerror = () => {
        cleanup();
        reject(new Error('Deezer API error'));
      };

      script.src = url + '&output=jsonp&callback=' + callbackName;
      document.body.appendChild(script);
    });
  }

  async function fetchDeezerSongs(query) {
    const url = API_URL + '?q=' + encodeURIComponent(query);

    try {
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error('Deezer API request failed');
      }
      return normalizeSongs(await response.json());
    } catch (error) {
      return normalizeSongs(await deezerJsonp(url));
    }
  }

  function normalizeSongs(data) {
    return (data.data || [])
      .filter(track => track.preview)
      .map(track => ({
        id: track.id,
        title: track.title,
        artist: track.artist.name,
        preview: track.preview,
        cover: track.album.cover_medium || track.album.cover,
      }));
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) {
      return '0:00';
    }

    const minutes = Math.floor(seconds / 60);
    const remaining = Math.floor(seconds % 60).toString().padStart(2, '0');
    return minutes + ':' + remaining;
  }

  function setPlaying(nextPlaying) {
    playing = nextPlaying;
    playIcon.style.display = playing ? 'none' : 'block';
    pauseIcon.style.display = playing ? 'block' : 'none';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  function ensureCoverImage() {
    let cover = document.getElementById('cover-art');
    if (cover.tagName.toLowerCase() === 'img') {
      return cover;
    }

    const img = document.createElement('img');
    img.id = 'cover-art';
    img.alt = 'Cover art';
    cover.replaceWith(img);
    return img;
  }

  function selectSong(index, autoplay) {
    if (!songs.length) {
      return;
    }

    currentIndex = (index + songs.length) % songs.length;
    const song = songs[currentIndex];
    const cover = ensureCoverImage();

    titleEl.textContent = song.title;
    artistEl.textContent = song.artist;
    cover.src = song.cover;
    cover.alt = song.title + ' cover';
    audio.src = song.preview;
    fill.style.width = '0%';
    currentTimeEl.textContent = '0:00';
    totalTimeEl.textContent = '0:30';
    renderActiveCard();

    if (autoplay) {
      audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      setPlaying(false);
    }
  }

  function renderActiveCard() {
    document.querySelectorAll('.track-card').forEach((card, index) => {
      card.classList.toggle('is-active', index === currentIndex);
    });
  }

  function renderSongs() {
    scroll.innerHTML = '';

    songs.forEach((song, index) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'track-card';
      card.setAttribute('aria-label', 'Play ' + song.title + ' by ' + song.artist);

      const cover = document.createElement('img');
      cover.className = 'track-cover';
      cover.src = song.cover;
      cover.alt = song.title + ' cover';

      const title = document.createElement('div');
      title.className = 'track-card-title';
      title.textContent = song.title;

      const artist = document.createElement('div');
      artist.className = 'track-card-artist';
      artist.textContent = song.artist;

      card.append(cover, title, artist);
      card.addEventListener('click', () => selectSong(index, true));
      scroll.appendChild(card);
    });

    renderActiveCard();
  }

  function showMessage(message) {
    scroll.innerHTML = '';
    const status = document.createElement('div');
    status.className = 'tracks-message';
    status.textContent = message;
    scroll.appendChild(status);
  }

  async function loadSongs(query) {
    const cleanQuery = query.trim() || DEFAULT_QUERY;
    sectionTitle.textContent = cleanQuery === DEFAULT_QUERY ? 'Top Tracks' : 'Results for "' + cleanQuery + '"';
    showMessage('Loading Deezer tracks...');

    try {
      songs = await fetchDeezerSongs(cleanQuery);
      if (!songs.length) {
        showMessage('No preview tracks found.');
        return;
      }

      renderSongs();
      selectSong(0, false);
    } catch (error) {
      showMessage('Impossible de charger les chansons Deezer pour le moment.');
      titleEl.textContent = 'Deezer indisponible';
      artistEl.textContent = 'Reessayez une autre recherche';
      setPlaying(false);
    }
  }

  playBtn.addEventListener('click', () => {
    if (!audio.src) {
      return;
    }

    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }

    audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
  });

  prevBtn.addEventListener('click', () => selectSong(currentIndex - 1, playing));
  nextBtn.addEventListener('click', () => selectSong(currentIndex + 1, playing));

  bar.addEventListener('click', (event) => {
    if (!audio.duration) {
      return;
    }

    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audio.currentTime = audio.duration * pct;
  });

  audio.addEventListener('loadedmetadata', () => {
    totalTimeEl.textContent = formatTime(audio.duration);
  });

  audio.addEventListener('timeupdate', () => {
    const duration = audio.duration || 30;
    const pct = (audio.currentTime / duration) * 100;
    fill.style.width = Math.max(0, Math.min(100, pct)) + '%';
    currentTimeEl.textContent = formatTime(audio.currentTime);
  });

  audio.addEventListener('ended', () => selectSong(currentIndex + 1, true));

  searchForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loadSongs(searchInput.value);
  });

  seeAll.addEventListener('click', () => {
    searchInput.value = '';
    loadSongs(DEFAULT_QUERY);
  });

  loadSongs(DEFAULT_QUERY);
})();
