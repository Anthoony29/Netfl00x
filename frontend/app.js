import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { getAnalytics } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-analytics.js";

// User's Firebase Configuration
// User's Firebase Configuration (Loaded from config.js)
const firebaseConfig = {
    apiKey: window.CONFIG.FIREBASE_API_KEY,
    authDomain: window.CONFIG.FIREBASE_AUTH_DOMAIN,
    projectId: window.CONFIG.FIREBASE_PROJECT_ID,
    storageBucket: window.CONFIG.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: window.CONFIG.FIREBASE_MESSAGING_SENDER_ID,
    appId: window.CONFIG.FIREBASE_APP_ID,
    measurementId: window.CONFIG.FIREBASE_MEASUREMENT_ID
};


// Initialize Firebase
let auth;
let analytics;
try {
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    analytics = getAnalytics(app);
} catch (error) {
    console.warn("Firebase not properly configured. Proceeding with mock authentication for demo purposes.");
}

const provider = new GoogleAuthProvider();

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const mainAppScreen = document.getElementById('main-app');
const googleSignInBtn = document.getElementById('google-signin-btn');
const logoutBtn = document.getElementById('logout-btn');
const authErrorMsg = document.getElementById('auth-error');
const userAvatar = document.getElementById('user-avatar');

// Mock Authentication State (if Firebase fails)
let isUserMockAuthenticated = false;

// Handle Auth State Changes
if (auth) {
    onAuthStateChanged(auth, (user) => {
        if (user) {
            // User is signed in
            showApp(user);
        } else {
            // User is signed out
            showLogin();
        }
    });
} else {
    // If Firebase isn't correctly set up, fallback to simple toggle
    showLogin();
}

function showLogin() {
    loginScreen.classList.add('active');
    mainAppScreen.classList.remove('active');
}

function showApp(user) {
    loginScreen.classList.remove('active');
    mainAppScreen.classList.add('active');

    if (user && user.photoURL) {
        userAvatar.src = user.photoURL;
    }

    // Fetch movies when app is shown
    fetchMovies();
}

// Sign In
googleSignInBtn.addEventListener('click', () => {
    if (auth) {
        signInWithPopup(auth, provider)
            .then((result) => {
                const user = result.user;
                console.log("Logged in as:", user.displayName);
            }).catch((error) => {
                authErrorMsg.textContent = `Erreur: ${error.message}`;
            });
    } else {
        // Mock login
        isUserMockAuthenticated = true;
        showApp({
            displayName: "Guest User",
            photoURL: "https://upload.wikimedia.org/wikipedia/commons/0/0b/Netflix-avatar.png"
        });
    }
});

// Sign Out
logoutBtn.addEventListener('click', () => {
    if (auth) {
        signOut(auth).then(() => {
            console.log("Signed out successfully");
        }).catch((error) => {
            console.error(error);
        });
    } else {
        isUserMockAuthenticated = false;
        showLogin();
    }
});

// Header scroll effect
window.addEventListener('scroll', () => {
    const header = document.querySelector('.app-header');
    if (window.scrollY > 50) {
        header.classList.add('scrolled');
    } else {
        header.classList.remove('scrolled');
    }
});

// --- Watched Movies Management ---
let watchedMovies = JSON.parse(localStorage.getItem('netfl00x_watched')) || [];

function saveWatched() {
    localStorage.setItem('netfl00x_watched', JSON.stringify(watchedMovies));
}

function isWatched(id) {
    return watchedMovies.some(m => m.id === id);
}

function toggleWatched(movie) {
    const index = watchedMovies.findIndex(m => m.id === movie.id);
    if (index > -1) {
        watchedMovies.splice(index, 1);
    } else {
        watchedMovies.push({
            id: movie.id,
            title: movie.title,
            imageUrl: movie.imageUrl,
            synopsis: movie.synopsis
        });
    }
    saveWatched();

    // Refresh current view if we are on the list page
    if (watchedSection.style.display === 'block') {
        renderWatchedMovies();
    }

    // Refresh trending posters to update badges
    fetchMovies();
}

// --- Movie Data Fetching and Dominant Color / Display Logic ---
const API_URL = "http://localhost:3000/api/movies";

async function fetchMovies() {
    const container = document.getElementById('trending-movies-container');

    try {
        const response = await fetch(API_URL);
        const data = await response.json();

        if (data.success && data.data && data.data.length > 0) {
            renderMovies(data.data, container);
            // Only set hero if not already set or specifically requested
            if (!document.getElementById('hero-title').textContent || document.getElementById('hero-title').textContent === 'Chargement...') {
                setHeroMovie(data.data[Math.floor(Math.random() * Math.min(5, data.data.length))]);
            }
        } else {
            throw new Error("Invalid format");
        }
    } catch (error) {
        console.error("Failed fetching movies", error);
        container.innerHTML = "<p>Erreur lors du chargement des films. Veuillez vérifier que le backend tourne.</p>";
    }
}

function renderMovies(movies, container) {
    container.innerHTML = '';

    movies.forEach(movie => {
        const poster = document.createElement('div');
        poster.className = 'poster-item';

        const watchedBadge = isWatched(movie.id) ? '<div class="watched-badge">VU</div>' : '';

        poster.innerHTML = `
            ${watchedBadge}
            <img src="${movie.imageUrl}" alt="${movie.title}">
            <div class="poster-info">
                <h4>${movie.title}</h4>
            </div>
        `;

        // Add click event to change hero and open details
        poster.addEventListener('click', () => {
            setHeroMovie(movie);
            openMovieDetails(movie);
        });

        container.appendChild(poster);
    });
}

function setHeroMovie(movie) {
    const heroSection = document.getElementById('hero-section');
    const heroTitle = document.getElementById('hero-title');
    const heroSynopsis = document.getElementById('hero-synopsis');

    heroTitle.textContent = movie.title;
    heroSynopsis.textContent = movie.synopsis;

    // Set background image
    // we use a gradient to make text readable over the image
    heroSection.style.backgroundImage = `
        linear-gradient(to right, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.4) 60%, transparent 100%),
        url('${movie.imageUrl}')`;
}

// --- Modal Logic ---
const movieModal = document.getElementById('movie-modal');
const closeModalBtn = document.getElementById('close-modal');
const modalBody = document.getElementById('modal-body');

closeModalBtn.addEventListener('click', () => {
    movieModal.classList.remove('active');
    modalBody.innerHTML = '<div class="loading-spinner"></div>';
});

// Close when clicking outside of modal-content
window.addEventListener('click', (event) => {
    if (event.target === movieModal) {
        movieModal.classList.remove('active');
        modalBody.innerHTML = '<div class="loading-spinner"></div>';
    }
});

async function openMovieDetails(movieSummary) {
    movieModal.classList.add('active');

    // First, show the basic info we already have while loading
    modalBody.innerHTML = `
        <div class="modal-details">
            <div class="modal-poster">
                <img src="${movieSummary.imageUrl}" alt="${movieSummary.title}">
            </div>
            <div class="modal-info">
                <h2>${movieSummary.title}</h2>
                <div class="loading-spinner" style="margin: 20px 0;"></div>
                <p>Récupération des détails depuis IMDb...</p>
            </div>
        </div>
    `;

    try {
        const response = await fetch(`${API_URL.replace('/api/movies', '/api/movies/')}${movieSummary.id}`);
        const result = await response.json();

        if (result.success && result.data) {
            const data = result.data;
            modalBody.innerHTML = `
                <div class="modal-details">
                    <div class="modal-poster">
                        <img src="${movieSummary.imageUrl}" alt="${movieSummary.title}">
                    </div>
                    <div class="modal-info">
                        <h2>${movieSummary.title}</h2>
                        <div class="modal-meta">
                            <span class="modal-rating">⭐ ${data.rating} / 10</span>
                            <span>${data.year}</span>
                            <span>${data.duration}</span>
                        </div>
                        <p class="modal-plot">${data.plot}</p>
                        <p class="modal-actors"><strong>Distribution :</strong> ${data.actors.join(', ')}</p>
                        <div class="modal-actions">
                            <button id="toggle-watched-btn" class="${isWatched(movieSummary.id) ? 'secondary-btn' : 'primary-btn'}">
                                ${isWatched(movieSummary.id) ? 'Retirer des vus' : 'Marquer comme vu'}
                            </button>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('toggle-watched-btn').addEventListener('click', () => {
                toggleWatched(movieSummary);
                // Simple text toggle for instant feedback
                const btn = document.getElementById('toggle-watched-btn');
                const currentlyWatched = isWatched(movieSummary.id);
                btn.textContent = currentlyWatched ? 'Retirer des vus' : 'Marquer comme vu';
                btn.className = currentlyWatched ? 'secondary-btn' : 'primary-btn';
            });
        } else {
            throw new Error('Détails non trouvés');
        }
    } catch (error) {
        console.error("Error fetching details:", error);
        modalBody.innerHTML = `
            <div class="modal-details">
                <div class="modal-poster">
                    <img src="${movieSummary.imageUrl}" alt="${movieSummary.title}">
                </div>
                <div class="modal-info">
                    <h2>${movieSummary.title}</h2>
                    <p class="modal-plot">${movieSummary.synopsis}</p>
                    <div class="modal-actions">
                        <button id="toggle-watched-btn-fallback" class="${isWatched(movieSummary.id) ? 'secondary-btn' : 'primary-btn'}">
                            ${isWatched(movieSummary.id) ? 'Retirer des vus' : 'Marquer comme vu'}
                        </button>
                    </div>
                    <p style="color: red; margin-top: 20px;">Impossible de charger plus de détails pour le moment.</p>
                </div>
            </div>
        `;
        document.getElementById('toggle-watched-btn-fallback').addEventListener('click', () => {
            toggleWatched(movieSummary);
            const btn = document.getElementById('toggle-watched-btn-fallback');
            const currentlyWatched = isWatched(movieSummary.id);
            btn.textContent = currentlyWatched ? 'Retirer des vus' : 'Marquer comme vu';
            btn.className = currentlyWatched ? 'secondary-btn' : 'primary-btn';
        });
    }
}

// --- Search Logic ---
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchSection = document.getElementById('search-section');
const searchResultsContainer = document.getElementById('search-results-container');
const searchTitle = document.getElementById('search-title');
const heroSection = document.getElementById('hero-section');
const contentRows = document.querySelector('.content-rows');

async function handleSearch() {
    const query = searchInput.value.trim();
    if (!query) return;

    // Hide hero and normal rows, show search section
    heroSection.style.display = 'none';
    contentRows.style.display = 'none';
    searchSection.style.display = 'block';

    searchTitle.textContent = `Recherche en cours pour "${query}"...`;
    searchResultsContainer.innerHTML = '<div class="loading-spinner"></div>';

    try {
        const response = await fetch(`${API_URL.replace('/api/movies', '/api/search')}?q=${encodeURIComponent(query)}`);
        const result = await response.json();

        if (result.success && result.data && result.data.length > 0) {
            searchTitle.textContent = `Résultats pour "${query}"`;
            searchResultsContainer.innerHTML = '';

            result.data.forEach(movie => {
                const poster = document.createElement('div');
                poster.className = 'poster-item';
                poster.innerHTML = `
                    <img src="${movie.imageUrl}" alt="${movie.title}">
                    <div class="poster-info">
                        <h4>${movie.title}</h4>
                    </div>
                `;

                poster.addEventListener('click', () => {
                    openMovieDetails(movie);
                });

                searchResultsContainer.appendChild(poster);
            });
        } else {
            searchTitle.textContent = `Aucun résultat pour "${query}"`;
            searchResultsContainer.innerHTML = '';
        }
    } catch (error) {
        console.error("Search error:", error);
        searchTitle.textContent = `Erreur lors de la recherche pour "${query}"`;
        searchResultsContainer.innerHTML = '';
    }
}

searchBtn.addEventListener('click', handleSearch);
searchInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleSearch();
});

// --- Navigation Logic ---
const navHome = document.getElementById('nav-home');
const navList = document.getElementById('nav-list');
const watchedSection = document.getElementById('watched-section');
const watchedMoviesContainer = document.getElementById('watched-movies-container');

function resetSections() {
    searchSection.style.display = 'none';
    watchedSection.style.display = 'none';
    heroSection.style.display = 'flex';
    contentRows.style.display = 'block';

    // Reset active nav
    document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
}

function renderWatchedMovies() {
    watchedMoviesContainer.innerHTML = '';

    if (watchedMovies.length === 0) {
        watchedMoviesContainer.innerHTML = '<p style="color: var(--gray-light); grid-column: 1/-1; text-align: center; padding: 50px;">Vous n\'avez pas encore ajouté de films à votre liste.</p>';
        return;
    }

    watchedMovies.forEach(movie => {
        const poster = document.createElement('div');
        poster.className = 'poster-item';
        poster.innerHTML = `
            <div class="watched-badge">VU</div>
            <img src="${movie.imageUrl}" alt="${movie.title}">
            <div class="poster-info">
                <h4>${movie.title}</h4>
            </div>
        `;

        poster.addEventListener('click', () => {
            openMovieDetails(movie);
        });

        watchedMoviesContainer.appendChild(poster);
    });
}

navHome.addEventListener('click', (e) => {
    e.preventDefault();
    resetSections();
    navHome.classList.add('active');
    searchInput.value = '';
});

navList.addEventListener('click', (e) => {
    e.preventDefault();
    resetSections();

    heroSection.style.display = 'none';
    contentRows.style.display = 'none';
    watchedSection.style.display = 'block';
    navList.classList.add('active');

    renderWatchedMovies();
});

// Search back to home link (legacy)
document.querySelector('.nav-links a.active').addEventListener('click', (e) => {
    if (e.target.id === 'nav-home') return; // Handled above
    e.preventDefault();
    resetSections();
    navHome.classList.add('active');
});
