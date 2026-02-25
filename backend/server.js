const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// In-memory cache for scraped movies
let moviesCache = [];
let lastScrapeTime = 0;
const CACHE_DURATION = 1000 * 60 * 60; // 1 hour

// Extended cache for details and searches
const detailsCache = new Map();
const searchCache = new Map();
const EXTENDED_CACHE_DURATION = 1000 * 60 * 60 * 12; // 12 hours for specific details/searches

// Helper to clean old cache entries
function cleanCache(cache, duration) {
    const now = Date.now();
    for (const [key, value] of cache.entries()) {
        if (now - value.timestamp > duration) {
            cache.delete(key);
        }
    }
}

// Helper to delay scraping if necessary
const delay = (ms) => new Promise(res => setTimeout(res, ms));

async function scrapeIMDB() {
    try {
        console.log("Starting IMDB scraping...");
        // Use proper User-Agent to avoid getting blocked by IMDB
        const response = await axios.get('https://www.imdb.com/chart/moviemeter/', {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'en-US,en;q=0.9',
            }
        });

        const $ = cheerio.load(response.data);
        const movies = [];

        // IMDB HTML structure check (this structure changes frequently, we look for the generic ul list items)
        const listItems = $('ul.ipc-metadata-list > li.ipc-metadata-list-summary-item').slice(0, 20); // Top 20 trending

        listItems.each((index, element) => {
            const titleEl = $(element).find('.ipc-title__text');
            // Remove the ranking number (e.g., "1. " or "2 (no change)")
            let rawTitle = titleEl.text().trim();
            let title = rawTitle.replace(/^\d+\.\s*/, '');

            let imgEl = $(element).find('img.ipc-image');

            // The srcset has the highest quality image at the very end
            let srcset = imgEl.attr('srcset') || '';
            let imageUrl = imgEl.attr('src') || '';

            if (srcset) {
                // Split by comma, but be careful because URLs might not contain commas themselves in this specific srcset format
                // Format is typically: "url1 1x, url2 2x, url3 3x"
                const sources = srcset.split(', ');
                if (sources.length > 0) {
                    // Get the last source and take just the URL part
                    imageUrl = sources[sources.length - 1].split(' ')[0];
                }
            }

            // If the URL contains generic Amazon scaling params, try to strip them to get original/high quality
            if (imageUrl && imageUrl.includes('._V1_')) {
                // Replace everything from ._V1_ to the extension with just the extension
                imageUrl = imageUrl.replace(/\._V1_.*(\.[a-zA-Z]+)$/, '$1');
            }

            // Note: IMDB sometimes loads images lazily. We try to grab the best available source.
            if (!imageUrl) {
                imageUrl = 'https://via.placeholder.com/300x450?text=No+Image'; // Fallback
            }

            // Synopsis is often hard to get from the chart page directly on modern IMDB layouts,
            // so we might fake a small default synopsis or scrape the metadata line.
            // Let's grab some metadata as a "synopsis" substitution
            const metadataItems = [];
            $(element).find('.cli-title-metadata-item').each((i, meta) => {
                metadataItems.push($(meta).text());
            });
            const synopsis = metadataItems.join(' • ') || 'No synopsis available for this title at the moment. Enjoy this trending movie!';

            // Extract real IMDb ID from the link to use for detailed scraping
            let detailLink = $(element).find('a').first().attr('href');
            let realId = `movie-${index}`;
            if (detailLink) {
                const match = detailLink.match(/title\/(tt\d+)/);
                if (match) realId = match[1];
            }

            if (title && imageUrl) {
                movies.push({
                    id: realId,
                    title,
                    imageUrl,
                    synopsis
                });
            }
        });

        console.log(`Scraped ${movies.length} movies successfully.`);
        if (movies.length > 0) {
            moviesCache = movies;
            lastScrapeTime = Date.now();
        }
        return moviesCache;

    } catch (error) {
        console.error('Error scraping IMDB:', error.message);
        // If we fail but have cache, return cache
        if (moviesCache.length > 0) return moviesCache;

        // Return fallback data if scraping fails (e.g., 403 Forbidden)
        return getFallbackMovies();
    }
}

function getFallbackMovies() {
    return [
        {
            id: 'fb-1',
            title: 'Inception',
            imageUrl: 'https://m.media-amazon.com/images/I/91Rc8cAihrL._AC_SY679_.jpg',
            synopsis: 'A thief who steals corporate secrets through the use of dream-sharing technology is given the inverse task of planting an idea into the mind of a C.E.O.'
        },
        {
            id: 'fb-2',
            title: 'Interstellar',
            imageUrl: 'https://m.media-amazon.com/images/I/A1JVqNMI7UL._AC_SY679_.jpg',
            synopsis: 'A team of explorers travel through a wormhole in space in an attempt to ensure humanity\'s survival.'
        },
        {
            id: 'fb-3',
            title: 'The Dark Knight',
            imageUrl: 'https://m.media-amazon.com/images/I/91KkWf50SoL._AC_SY679_.jpg',
            synopsis: 'When the menace known as the Joker wreaks havoc and chaos on the people of Gotham, Batman must accept one of the greatest psychological and physical tests of his ability to fight injustice.'
        },
        {
            id: 'fb-4',
            title: 'Pulp Fiction',
            imageUrl: 'https://m.media-amazon.com/images/I/81UTs3sC5hL._AC_SY679_.jpg',
            synopsis: 'The lives of two mob hitmen, a boxer, a gangster and his wife, and a pair of diner bandits intertwine in four tales of violence and redemption.'
        },
        {
            id: 'fb-5',
            title: 'The Matrix',
            imageUrl: 'https://m.media-amazon.com/images/I/51EG732BV3L._AC_SY679_.jpg',
            synopsis: 'A computer hacker learns from mysterious rebels about the true nature of his reality and his role in the war against its controllers.'
        }
    ];
}

// Routes
app.get('/api/movies', async (req, res) => {
    // Check cache
    if (moviesCache.length > 0 && (Date.now() - lastScrapeTime < CACHE_DURATION)) {
        console.log("Serving movies from cache");
        return res.json({ success: true, source: 'cache', data: moviesCache });
    }

    // Scrape
    const movies = await scrapeIMDB();

    res.json({ success: true, source: 'scrape', data: movies });
});

// Detail Scraper Route
app.get('/api/movies/:id', async (req, res) => {
    const movieId = req.params.id;
    if (!movieId || !movieId.startsWith('tt')) {
        return res.status(400).json({ success: false, error: 'Invalid IMDb ID' });
    }

    // Check cache
    cleanCache(detailsCache, EXTENDED_CACHE_DURATION);
    if (detailsCache.has(movieId)) {
        console.log(`Serving details for ${movieId} from cache`);
        return res.json({ success: true, source: 'cache', data: detailsCache.get(movieId).data });
    }

    try {
        console.log(`Scraping details for ${movieId}...`);
        const response = await axios.get(`https://www.imdb.com/title/${movieId}/`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
            }
        });

        const $ = cheerio.load(response.data);

        // Extract synopsis (usually plot-xl or similar specific elements)
        let plot = $('span[data-testid="plot-xl"]').text() || $('span[data-testid="plot-xs"]').text() || $('.ipc-html-content-inner-div').first().text();

        // Extract rating
        let rating = $('div[data-testid="hero-rating-bar__aggregate-rating__score"] span').first().text();
        if (!rating) rating = "N/A";

        // Extract duration & year
        const metadataList = $('ul.ipc-inline-list').first().find('li').map((i, el) => $(el).text()).get();
        let year = metadataList[0] || "N/A";
        let duration = metadataList.find(item => item.includes('h') || item.includes('m')) || "N/A";

        // Extract actors
        const actors = [];
        $('a[data-testid="title-cast-item__actor"]').slice(0, 10).each((i, el) => {
            actors.push($(el).text());
        });

        const result = {
            id: movieId,
            plot,
            rating,
            duration,
            year,
            actors
        };

        // Cache the result
        detailsCache.set(movieId, { data: result, timestamp: Date.now() });

        res.json({
            success: true,
            source: 'scrape',
            data: result
        });
    } catch (error) {
        console.error(`Error scraping details for ${movieId}:`, error.message);
        res.status(500).json({ success: false, error: 'Failed to fetch details' });
    }
});

app.get('/api/search', async (req, res) => {
    const query = req.query.q;
    if (!query) {
        return res.status(400).json({ success: false, error: 'Query parameter "q" is required' });
    }

    const normalizedQuery = query.toLowerCase().trim();

    // Check cache
    cleanCache(searchCache, EXTENDED_CACHE_DURATION);
    if (searchCache.has(normalizedQuery)) {
        console.log(`Serving search results for "${query}" from cache`);
        return res.json({ success: true, source: 'cache', data: searchCache.get(normalizedQuery).data });
    }

    try {
        console.log(`Searching IMDB for "${query}"...`);
        const response = await axios.get(`https://www.imdb.com/find/?q=${encodeURIComponent(query)}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Accept-Language': 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7',
            }
        });

        const $ = cheerio.load(response.data);
        const results = [];

        // IMDB search results list - using the structure identified in the test
        const searchItems = $('li.ipc-metadata-list-summary-item').slice(0, 10);

        searchItems.each((index, element) => {
            // Title and link
            let titleEl = $(element).find('.ipc-title').find('a').first();
            let title = titleEl.text().trim();
            if (!title) return;

            let detailLink = titleEl.attr('href');
            let realId = `search-${index}`;

            if (detailLink) {
                const match = detailLink.match(/title\/(tt\d+)/);
                if (match) realId = match[1];
            }

            // Image
            let imgEl = $(element).find('.ipc-poster img.ipc-image');

            let srcset = imgEl.attr('srcset') || '';
            let imageUrl = imgEl.attr('src') || '';

            if (srcset) {
                const sources = srcset.split(', ');
                if (sources.length > 0) {
                    imageUrl = sources[sources.length - 1].split(' ')[0];
                }
            }

            if (imageUrl && imageUrl.includes('._V1_')) {
                imageUrl = imageUrl.replace(/\._V1_.*(\.[a-zA-Z]+)$/, '$1'); // High res
            }

            if (!imageUrl) {
                imageUrl = 'https://via.placeholder.com/300x450?text=No+Image';
            }

            // Metadata
            const metaInfo = [];
            $(element).find('ul.ipc-inline-list li').each((i, meta) => {
                metaInfo.push($(meta).text());
            });
            const synopsis = metaInfo.join(' • ');

            if (title && realId.startsWith('tt')) {
                results.push({
                    id: realId,
                    title,
                    imageUrl,
                    synopsis: synopsis || 'Film / Série trouvé(e)'
                });
            }
        });

        // Cache the result
        searchCache.set(normalizedQuery, { data: results, timestamp: Date.now() });

        res.json({ success: true, source: 'scrape', data: results });

    } catch (error) {
        console.error(`Error searching IMDB for ${query}:`, error.message);
        res.status(500).json({ success: false, error: 'Failed to execute search' });
    }
});

app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

// Start server
app.listen(PORT, () => {
    console.log(`Backend server running on port ${PORT}`);
    // Initial scrape on startup
    scrapeIMDB();
});
