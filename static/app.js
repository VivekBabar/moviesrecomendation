// Movie Recommender Application State
const defaultApiKey = 'bfbd1fc5d7292533e8f52f556b24423e';

// Auto-store default TMDB key if none configured
if (!localStorage.getItem('tmdb_api_key')) {
    localStorage.setItem('tmdb_api_key', defaultApiKey);
}

const state = {
    movies: [], // Holds all {id, title} for search
    selectedMovie: null,
    recommendations: [],
    watchlist: JSON.parse(localStorage.getItem('mr_watchlist') || '[]'),
    tmdbApiKey: localStorage.getItem('tmdb_api_key') || defaultApiKey,
    activeSuggestionIndex: -1,
    isListening: false
};

// DOM Elements
const searchInput = document.getElementById('search-input');
const suggestionsBox = document.getElementById('suggestions-box');
const recommendBtn = document.getElementById('btn-recommend');
const surpriseBtn = document.getElementById('btn-surprise');
const resultsSection = document.getElementById('results-section');
const selectedMovieTitle = document.getElementById('selected-movie-title');
const cardsGrid = document.getElementById('cards-grid');

// Modals & Drawers
const detailsModal = document.getElementById('details-modal');
const watchlistDrawer = document.getElementById('watchlist-drawer');
const openWatchlistBtn = document.getElementById('open-watchlist');
const watchlistCountBadge = document.getElementById('watchlist-count');

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    loadMoviesList();
    initEventListeners();
    updateWatchlistUI();
    
    // Load initial default movie if none selected to make homepage look exciting
    setTimeout(() => {
        if (state.movies.length > 0) {
            // Pick a popular default like Avatar or a random one
            const defaultMovie = state.movies.find(m => m.title === "Avatar") || state.movies[Math.floor(Math.random() * state.movies.length)];
            if (defaultMovie) {
                getRecommendations(defaultMovie.title);
            }
        }
    }, 800);
});

// Event Listeners
function initEventListeners() {
    // Search Autocomplete
    searchInput.addEventListener('input', handleSearchInput);
    searchInput.addEventListener('keydown', handleSearchKeydown);
    
    // Hide suggestions when clicking outside
    document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !suggestionsBox.contains(e.target)) {
            hideSuggestions();
        }
    });

    // Recommend Button
    recommendBtn.addEventListener('click', () => {
        const val = searchInput.value.trim();
        if (val) {
            getRecommendations(val);
        }
    });

    // Surprise Me
    surpriseBtn.addEventListener('click', handleSurpriseMe);

    // Voice Search Feature
    const voiceBtn = document.getElementById('btn-voice');
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.lang = 'en-US';
        recognition.interimResults = false;

        voiceBtn.addEventListener('click', () => {
            if (state.isListening) {
                recognition.stop();
            } else {
                recognition.start();
            }
        });

        recognition.onstart = () => {
            state.isListening = true;
            voiceBtn.classList.add('listening');
            voiceBtn.innerHTML = '<i class="fas fa-microphone-alt"></i>';
            searchInput.placeholder = "Listening...";
            searchInput.value = '';
        };

        recognition.onend = () => {
            state.isListening = false;
            voiceBtn.classList.remove('listening');
            voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
            searchInput.placeholder = "Type or speak a movie title...";
        };

        recognition.onresult = (e) => {
            const transcript = e.results[0][0].transcript;
            const cleanTranscript = transcript.replace(/\.$/g, ''); // Remove trailing dot
            searchInput.value = cleanTranscript;
            getRecommendations(cleanTranscript);
        };

        recognition.onerror = (e) => {
            console.error('Speech recognition error:', e);
            state.isListening = false;
            voiceBtn.classList.remove('listening');
            voiceBtn.innerHTML = '<i class="fas fa-microphone"></i>';
            searchInput.placeholder = "Type or speak a movie title...";
        };
    } else {
        voiceBtn.style.display = 'none';
        console.warn('Speech recognition not supported in this browser.');
    }

    // Watchlist Drawer
    openWatchlistBtn.addEventListener('click', () => {
        watchlistDrawer.classList.toggle('open');
    });
    document.getElementById('close-watchlist').addEventListener('click', () => {
        watchlistDrawer.classList.remove('open');
    });



    // Close Modals
    document.querySelectorAll('.modal-close').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const modal = e.target.closest('.modal-backdrop');
            closeModal(modal);
        });
    });

    detailsModal.addEventListener('click', (e) => {
        if (e.target === detailsModal) closeModal(detailsModal);
    });

}

// Fetch all movie titles
async function loadMoviesList() {
    try {
        const res = await fetch('/api/movies');
        if (!res.ok) throw new Error('Failed to load movie database');
        state.movies = await res.json();
    } catch (err) {
        console.error('Error loading movies:', err);
    }
}

// Filter movies and show suggestions
function handleSearchInput() {
    const val = searchInput.value.trim().toLowerCase();
    state.activeSuggestionIndex = -1;
    
    if (!val) {
        hideSuggestions();
        return;
    }

    // Fuzzy matching: titles containing phrase
    const filtered = state.movies
        .filter(m => m.title.toLowerCase().includes(val))
        .slice(0, 10); // Limit to top 10

    if (filtered.length === 0) {
        hideSuggestions();
        return;
    }

    renderSuggestions(filtered);
}

function renderSuggestions(filteredList) {
    suggestionsBox.innerHTML = '';
    filteredList.forEach((movie, idx) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        div.textContent = movie.title;
        div.addEventListener('click', () => {
            searchInput.value = movie.title;
            hideSuggestions();
            getRecommendations(movie.title);
        });
        suggestionsBox.appendChild(div);
    });
    suggestionsBox.style.display = 'block';
}

function hideSuggestions() {
    suggestionsBox.style.display = 'none';
    state.activeSuggestionIndex = -1;
}

// Handle keys in search input
function handleSearchKeydown(e) {
    const items = suggestionsBox.querySelectorAll('.suggestion-item');
    if (!items.length) return;

    if (e.key === 'ArrowDown') {
        e.preventDefault();
        state.activeSuggestionIndex = (state.activeSuggestionIndex + 1) % items.length;
        updateActiveSuggestion(items);
    } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        state.activeSuggestionIndex = (state.activeSuggestionIndex - 1 + items.length) % items.length;
        updateActiveSuggestion(items);
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (state.activeSuggestionIndex >= 0 && state.activeSuggestionIndex < items.length) {
            items[state.activeSuggestionIndex].click();
        } else {
            recommendBtn.click();
        }
    } else if (e.key === 'Escape') {
        hideSuggestions();
    }
}

// Update Active suggestion highlighted index
function updateActiveSuggestion(items) {
    items.forEach((item, idx) => {
        if (idx === state.activeSuggestionIndex) {
            item.classList.add('active');
            searchInput.value = item.textContent;
        } else {
            item.classList.remove('active');
        }
    });
}

// Recommend completely random movie
function handleSurpriseMe() {
    if (state.movies.length === 0) return;
    const randomMovie = state.movies[Math.floor(Math.random() * state.movies.length)];
    searchInput.value = randomMovie.title;
    getRecommendations(randomMovie.title);
}

// Trigger recommendation API
async function getRecommendations(movieTitle) {
    // Show loading state
    recommendBtn.disabled = true;
    recommendBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading...';
    
    try {
        const res = await fetch('/api/recommend', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                movie: movieTitle,
                count: 10 // Recommend exactly 10 movies by default
            })
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || 'Server error');
        }

        const data = await res.json();
        
        state.selectedMovie = data.selected_movie;
        state.recommendations = data.recommendations;
        
        // Hide autocomplete suggestions
        hideSuggestions();

        // Update UI
        renderHero(state.selectedMovie);
        renderRecommendations(state.recommendations);
        
        // Show results title
        resultsSection.style.display = 'block';
        selectedMovieTitle.textContent = state.selectedMovie.title;
        
    } catch (err) {
        alert(err.message);
    } finally {
        recommendBtn.disabled = false;
        recommendBtn.innerHTML = '<i class="fas fa-magic"></i> Recommend';
    }
}

// Render Hero Billboard
async function renderHero(movie) {
    const heroSection = document.getElementById('hero-banner');
    const heroTitle = document.getElementById('hero-title');
    const heroDirector = document.getElementById('hero-director');
    const heroCast = document.getElementById('hero-cast');
    const heroTags = document.getElementById('hero-tags');
    const heroBtnDetails = document.getElementById('hero-btn-details');
    const heroBtnTrailer = document.getElementById('hero-btn-trailer');

    // Add year in title if TMDB gives it, initially fallback to default
    heroTitle.textContent = movie.title;
    heroDirector.textContent = movie.crew || 'Unknown';
    heroCast.textContent = movie.cast ? movie.cast.split(' ').slice(0, 3).join(' ') : 'Unknown';
    
    // Clear & load tags
    heroTags.innerHTML = '';
    if (movie.tags) {
        const tagList = movie.tags.split(' ').slice(0, 4);
        tagList.forEach(tag => {
            if (tag.toLowerCase() !== movie.title.toLowerCase()) {
                const span = document.createElement('span');
                span.className = 'tag-chip';
                span.textContent = tag;
                heroTags.appendChild(span);
            }
        });
    }

    // Set background image (dynamic backdrop if TMDB key is present)
    let backdropUrl = '/static/hero-default.jpg'; // fallback default gradient
    heroSection.style.backgroundImage = `linear-gradient(to top, rgba(12, 13, 18, 0.95) 15%, rgba(12, 13, 18, 0.5) 60%), url('${backdropUrl}')`;
    
    // Details Button click handler
    heroBtnDetails.onclick = () => showMovieDetails(movie);
    
    // Trailer Button click handler
    heroBtnTrailer.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(movie.title + ' official trailer')}`;
    heroBtnTrailer.target = '_blank';

    // Async Fetch TMDB backdrop and details
    if (state.tmdbApiKey && movie.id) {
        try {
            const data = await fetchTmdbMovie(movie.id);
            if (data) {
                if (data.backdrop_path) {
                    backdropUrl = `https://image.tmdb.org/t/p/w1280${data.backdrop_path}`;
                    heroSection.style.backgroundImage = `linear-gradient(to top, rgba(12, 13, 18, 0.95) 15%, rgba(12, 13, 18, 0.5) 60%), url('${backdropUrl}')`;
                }
                const year = data.release_date ? data.release_date.split('-')[0] : '';
                if (year) {
                    heroTitle.textContent = `${movie.title} (${year})`;
                }
            }
        } catch (e) {
            console.error('Error loading TMDB backdrop', e);
        }
    }
}

// Render Recommendations Grid
function renderRecommendations(list) {
    cardsGrid.innerHTML = '';
    
    list.forEach((movie, index) => {
        const card = document.createElement('div');
        card.className = 'movie-card animate-fade-in';
        card.style.animationDelay = `${index * 0.08}s`;
        
        // Poster wrapper with fallback
        const posterWrapper = document.createElement('div');
        posterWrapper.className = 'movie-card-poster';
        
        const img = document.createElement('img');
        img.src = movie.poster_url;
        img.alt = movie.title;
        img.loading = 'lazy';
        
        // Handle image loading error
        img.onerror = () => {
            posterWrapper.innerHTML = `
                <div class="poster-fallback">
                    <div class="poster-fallback-logo"><i class="fas fa-film"></i></div>
                    <div class="poster-fallback-title">${movie.title}</div>
                    <div class="movie-card-meta">${movie.crew ? movie.crew.split(',')[0] : ''}</div>
                </div>
            `;
        };
        posterWrapper.appendChild(img);
        
        // Overlay when hovered
        const overlay = document.createElement('div');
        overlay.className = 'movie-card-overlay';
        
        const cardActions = document.createElement('div');
        cardActions.className = 'movie-card-actions';
        
        const btnDetails = document.createElement('button');
        btnDetails.className = 'btn btn-primary btn-icon';
        btnDetails.innerHTML = '<i class="fas fa-info"></i>';
        btnDetails.title = 'View Details';
        btnDetails.onclick = (e) => {
            e.stopPropagation();
            showMovieDetails(movie);
        };
        
        const btnWatchlist = document.createElement('button');
        btnWatchlist.className = 'btn btn-secondary btn-icon';
        
        const inWatchlist = isMovieInWatchlist(movie.title);
        btnWatchlist.innerHTML = inWatchlist ? '<i class="fas fa-check" style="color: #10b981;"></i>' : '<i class="fas fa-plus"></i>';
        btnWatchlist.title = inWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist';
        btnWatchlist.onclick = (e) => {
            e.stopPropagation();
            toggleWatchlist(movie);
            btnWatchlist.innerHTML = isMovieInWatchlist(movie.title) ? '<i class="fas fa-check" style="color: #10b981;"></i>' : '<i class="fas fa-plus"></i>';
        };
        
        cardActions.appendChild(btnDetails);
        cardActions.appendChild(btnWatchlist);
        overlay.appendChild(cardActions);
        posterWrapper.appendChild(overlay);

        // Movie Info Text
        const info = document.createElement('div');
        info.className = 'movie-card-info';
        
        const titleEl = document.createElement('div');
        titleEl.className = 'movie-card-title';
        titleEl.textContent = movie.title;
        
        const metaEl = document.createElement('div');
        metaEl.className = 'movie-card-meta';
        const primaryDirector = movie.crew ? movie.crew.split(' ').slice(0,2).join(' ') : 'Unknown';
        metaEl.innerHTML = `<span class="director-text"><i class="fas fa-video" style="font-size: 0.75rem;"></i> ${primaryDirector}</span>`;

        info.appendChild(titleEl);
        info.appendChild(metaEl);

        card.appendChild(posterWrapper);
        card.appendChild(info);
        
        // Card click triggers recommendations on this movie
        card.addEventListener('click', () => {
            searchInput.value = movie.title;
            getRecommendations(movie.title);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        cardsGrid.appendChild(card);
        
        // Asynchronously load actual poster & rating from TMDB if API key is present
        if (state.tmdbApiKey && movie.id) {
            fetchTmdbMovie(movie.id).then(data => {
                if (data) {
                    if (data.poster_path) {
                        img.src = `https://image.tmdb.org/t/p/w500${data.poster_path}`;
                    }
                    
                    const rating = data.vote_average ? data.vote_average.toFixed(1) : null;
                    const year = data.release_date ? data.release_date.split('-')[0] : null;
                    
                    if (rating && rating !== "0.0") {
                        const rBadge = document.createElement('div');
                        rBadge.className = 'rating-badge';
                        rBadge.innerHTML = `<i class="fas fa-star"></i> ${rating}`;
                        posterWrapper.appendChild(rBadge);
                    }
                    
                    if (year) {
                        const yBadge = document.createElement('span');
                        yBadge.className = 'year-badge';
                        yBadge.textContent = year;
                        metaEl.appendChild(yBadge);
                    }
                }
            }).catch(e => console.error('TMDB poster fetch error:', e));
        }
    });
}

// Show Movie Details Modal
async function showMovieDetails(movie) {
    const modalTitle = document.getElementById('details-movie-title');
    const modalImg = document.getElementById('details-movie-poster');
    const modalDirector = document.getElementById('details-movie-director');
    const modalCast = document.getElementById('details-movie-cast');
    const modalTags = document.getElementById('details-movie-tags');
    const btnFindSimilar = document.getElementById('modal-find-similar');
    const btnWatchTrailer = document.getElementById('modal-watch-trailer');
    const btnModalWatchlist = document.getElementById('modal-watchlist-toggle');

    modalTitle.textContent = movie.title;
    modalImg.src = movie.poster_url;
    
    modalImg.onerror = () => {
        modalImg.src = `https://placehold.co/300x450/111111/ffffff/png?text=${encodeURIComponent(movie.title)}`;
    };

    modalDirector.textContent = movie.crew || 'Unknown';
    modalCast.textContent = movie.cast || 'Unknown';
    
    modalTags.innerHTML = '';
    if (movie.tags) {
        const tagList = movie.tags.split(' ').slice(0, 8);
        tagList.forEach(tag => {
            if (tag.toLowerCase() !== movie.title.toLowerCase()) {
                const span = document.createElement('span');
                span.className = 'tag-chip';
                span.textContent = tag;
                modalTags.appendChild(span);
            }
        });
    }

    // Modal action: Find similar movies
    btnFindSimilar.onclick = () => {
        searchInput.value = movie.title;
        getRecommendations(movie.title);
        closeModal(detailsModal);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Modal action: Watch Trailer on YouTube
    btnWatchTrailer.href = `https://www.youtube.com/results?search_query=${encodeURIComponent(movie.title + ' official trailer')}`;
    btnWatchTrailer.target = '_blank';

    // Watchlist state sync
    const updateModalWatchlistBtn = () => {
        const inWatchlist = isMovieInWatchlist(movie.title);
        btnModalWatchlist.className = inWatchlist ? 'btn btn-secondary' : 'btn btn-primary';
        btnModalWatchlist.innerHTML = inWatchlist ? '<i class="fas fa-check"></i> In Watchlist' : '<i class="fas fa-plus"></i> Add to Watchlist';
    };
    
    updateModalWatchlistBtn();
    btnModalWatchlist.onclick = () => {
        toggleWatchlist(movie);
        updateModalWatchlistBtn();
        renderRecommendations(state.recommendations); // sync card checkmarks
    };

    openModal(detailsModal);

    // Asynchronously fetch TMDB details for modal if API key is present
    if (state.tmdbApiKey && movie.id) {
        try {
            const data = await fetchTmdbMovie(movie.id);
            if (data) {
                if (data.poster_path) {
                    modalImg.src = `https://image.tmdb.org/t/p/w500${data.poster_path}`;
                }
                const year = data.release_date ? data.release_date.split('-')[0] : '';
                if (year) {
                    modalTitle.textContent = `${movie.title} (${year})`;
                }
                
                // If TMDB provides overview/description, we display it
                let overviewEl = document.getElementById('details-movie-overview');
                if (!overviewEl) {
                    const overviewDiv = document.createElement('div');
                    overviewDiv.id = 'details-movie-overview';
                    overviewDiv.className = 'details-info-section';
                    overviewDiv.innerHTML = `<h4>Overview</h4><p id="movie-overview-text" style="color: var(--text-secondary);"></p>`;
                    document.querySelector('.details-info').insertBefore(overviewDiv, document.querySelector('.details-info-section'));
                    overviewEl = overviewDiv;
                }
                document.getElementById('movie-overview-text').textContent = data.overview || 'No overview available.';
            }
        } catch (e) {
            console.error('TMDB modal fetch error', e);
        }
    } else {
        // Remove overview if no TMDB
        const overviewEl = document.getElementById('details-movie-overview');
        if (overviewEl) overviewEl.remove();
    }
}

// Watchlist Helpers
function isMovieInWatchlist(title) {
    return state.watchlist.some(m => m.title.toLowerCase() === title.toLowerCase());
}

function toggleWatchlist(movie) {
    if (isMovieInWatchlist(movie.title)) {
        state.watchlist = state.watchlist.filter(m => m.title.toLowerCase() !== movie.title.toLowerCase());
    } else {
        state.watchlist.push({
            id: movie.id,
            title: movie.title,
            poster_url: movie.poster_url,
            crew: movie.crew || '',
            cast: movie.cast || ''
        });
    }
    localStorage.setItem('mr_watchlist', JSON.stringify(state.watchlist));
    updateWatchlistUI();
}

function updateWatchlistUI() {
    const listBody = document.getElementById('watchlist-items');
    listBody.innerHTML = '';
    
    watchlistCountBadge.textContent = state.watchlist.length;
    watchlistCountBadge.style.display = state.watchlist.length > 0 ? 'inline-block' : 'none';

    if (state.watchlist.length === 0) {
        listBody.innerHTML = '<div class="watchlist-empty">Your watchlist is empty.<br>Add some recommendations!</div>';
        return;
    }

    state.watchlist.forEach(movie => {
        const item = document.createElement('div');
        item.className = 'watchlist-item';
        
        const poster = document.createElement('div');
        poster.className = 'watchlist-item-poster';
        const img = document.createElement('img');
        img.src = movie.poster_url;
        img.alt = movie.title;
        img.onerror = () => {
            img.src = `https://placehold.co/300x450/111111/ffffff/png?text=${encodeURIComponent(movie.title)}`;
        };
        poster.appendChild(img);

        const details = document.createElement('div');
        details.className = 'watchlist-item-details';
        
        const title = document.createElement('div');
        title.className = 'watchlist-item-title';
        title.textContent = movie.title;
        
        const meta = document.createElement('div');
        meta.className = 'watchlist-item-meta';
        meta.textContent = movie.crew ? movie.crew.split(' ').slice(0, 2).join(' ') : 'Unknown';
        
        details.appendChild(title);
        details.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'watchlist-item-actions';

        const btnSearch = document.createElement('button');
        btnSearch.className = 'btn btn-secondary btn-icon';
        btnSearch.style.width = '32px';
        btnSearch.style.height = '32px';
        btnSearch.innerHTML = '<i class="fas fa-search" style="font-size: 0.8rem;"></i>';
        btnSearch.onclick = () => {
            searchInput.value = movie.title;
            getRecommendations(movie.title);
            watchlistDrawer.classList.remove('open');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        };

        const btnRemove = document.createElement('button');
        btnRemove.className = 'btn btn-secondary btn-icon';
        btnRemove.style.width = '32px';
        btnRemove.style.height = '32px';
        btnRemove.innerHTML = '<i class="fas fa-trash" style="font-size: 0.8rem; color: #ef4444;"></i>';
        btnRemove.onclick = () => {
            toggleWatchlist(movie);
            renderRecommendations(state.recommendations); // sync card checkmarks
        };

        actions.appendChild(btnSearch);
        actions.appendChild(btnRemove);

        item.appendChild(poster);
        item.appendChild(details);
        item.appendChild(actions);

        listBody.appendChild(item);

        // Fetch TMDB poster asynchronously if key is present
        if (state.tmdbApiKey && movie.id) {
            fetchTmdbMovie(movie.id).then(data => {
                if (data && data.poster_path) {
                    img.src = `https://image.tmdb.org/t/p/w500${data.poster_path}`;
                }
            }).catch(e => console.error(e));
        }
    });
}

// TMDB API Cache & Fetcher
const tmdbCache = {};
async function fetchTmdbMovie(movieId) {
    if (!state.tmdbApiKey) return null;
    if (tmdbCache[movieId]) return tmdbCache[movieId];
    
    try {
        const res = await fetch(`https://api.themoviedb.org/3/movie/${movieId}?api_key=${state.tmdbApiKey}`);
        if (!res.ok) throw new Error('API key invalid or movie not found');
        const data = await res.json();
        tmdbCache[movieId] = data;
        return data;
    } catch (e) {
        console.error(`TMDB fetch error for movie ${movieId}:`, e);
        throw e;
    }
}

// Modal Toggle Helpers
function openModal(modal) {
    modal.classList.add('open');
}

function closeModal(modal) {
    if (modal) {
        modal.classList.remove('open');
    }
}
