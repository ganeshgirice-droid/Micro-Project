// Weather API configurations
const WEATHER_APIS = {
  openweather: {
    baseUrl: 'https://api.openweathermap.org/data/2.5/weather',
    // Using a demo API key - replace with your own for production
    apiKey: 'a912941d12065efe4b653030ed909336',
    getUrl(city) {
      return `${this.baseUrl}?q=${encodeURIComponent(city)}&units=metric&appid=${this.apiKey}`;
    },
    parseData: (data) => ({
      temp_C: Math.round(data.main.temp),
      weatherDesc: [{ value: data.weather[0].description }],
      humidity: data.main.humidity,
      windspeedKmph: Math.round(data.wind.speed * 3.6),
      FeelsLikeC: Math.round(data.main.feels_like),
      visibility: Math.round(data.visibility / 1000),
      areaName: [{ value: data.name }],
      country: [{ value: data.sys.country }]
    })
  },
  weatherapi: {
    baseUrl: 'https://api.weatherapi.com/v1/current.json',
    // Free tier key - 1 million calls per month
    apiKey: 'a912941d12065efe4b653030ed909336', // Real one
    getUrl(city) {
      return `${this.baseUrl}?key=${this.apiKey}&q=${encodeURIComponent(city)}&aqi=no`;
    },
    parseData: (data) => ({
      temp_C: Math.round(data.current.temp_c),
      weatherDesc: [{ value: data.current.condition.text }],
      humidity: data.current.humidity,
      windspeedKmph: Math.round(data.current.wind_kph),
      FeelsLikeC: Math.round(data.current.feelslike_c),
      visibility: Math.round(data.current.vis_km),
      areaName: [{ value: data.location.name }],
      country: [{ value: data.location.country }]
    })
  },
  wttr: {
    baseUrl: 'https://wttr.in/',
    getUrl: (city, timestamp) => `${this.baseUrl}${encodeURIComponent(city)}?format=j1&_=${timestamp}`,
    parseData: (data) => data // wttr.in already returns the format we expect
  }
};

// Robust weather fetching with automatic fallback
async function fetchWeatherData(city) {
  const timestamp = Date.now();
  let apiNames = ['openweather', 'weatherapi', 'wttr'];
  let lastError = null;

  for (let apiName of apiNames) {
    try {
      const api = WEATHER_APIS[apiName];
      let url;

      console.log(`Trying ${apiName} API for ${city}...`);

      if (apiName === 'openweather' || apiName === 'weatherapi') {
        url = api.getUrl(city);
      } else {
        url = api.getUrl(city, timestamp);
      }

      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const rawData = await response.json();
      const data = api.parseData(rawData);

      // Validate the parsed data
      if (apiName === 'wttr' && data && data.current_condition && data.nearest_area) {
        console.log(`✅ ${apiName} API succeeded for ${city}`);
        // Add API source info
        data.apiSource = apiName;
        return data;
      } else if ((apiName === 'openweather' || apiName === 'weatherapi') && data && data.temp_C !== undefined) {
        console.log(`✅ ${apiName} API succeeded for ${city}`);
        // Convert API format to wttr.in format
        return {
          current_condition: [{
            temp_C: data.temp_C,
            weatherDesc: data.weatherDesc,
            humidity: data.humidity,
            windspeedKmph: data.windspeedKmph,
            FeelsLikeC: data.FeelsLikeC,
            visibility: data.visibility
          }],
          nearest_area: [{
            areaName: data.areaName,
            country: data.country
          }],
          apiSource: apiName
        };
      }

      throw new Error(`Invalid data format from ${apiName} API`);
    } catch (error) {
      lastError = error;
      console.warn(`⚠️ ${apiName} failed for ${city}:`, error.message);
      continue; // Try next API
    }
  }

  // If all APIs fail, throw the last error
  console.error('❌ All APIs failed');
  throw lastError || new Error('Unable to fetch weather data from any API');
}

const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const refreshBtn = document.getElementById('refreshBtn');
const loading = document.getElementById('loading');
const errorMsg = document.getElementById('errorMsg');
const weatherDisplay = document.getElementById('weatherDisplay');

const cityName = document.getElementById('cityName');
const dateTime = document.getElementById('dateTime');
const temperature = document.getElementById('temperature');
const weatherDescription = document.getElementById('weatherDescription');
const humidity = document.getElementById('humidity');
const windSpeed = document.getElementById('windSpeed');
const feelsLike = document.getElementById('feelsLike');
const visibility = document.getElementById('visibility');

const commentForm = document.getElementById('commentForm');
const commentInput = document.getElementById('commentInput');
const commentError = document.getElementById('commentError');
const commentSubmitBtn = commentForm.querySelector('button[type="submit"]');
const commentsList = document.getElementById('commentsList');
const COMMENTS_KEY = 'weatherAppComments';

const citiesGrid = document.getElementById('citiesGrid');

// Major Indian cities
const indianCities = [
  'Mumbai', 'Delhi', 'Bangalore', 'Chennai', 'Kolkata', 'Hyderabad', 
  'Pune', 'Ahmedabad', 'Jaipur', 'Surat', 'Lucknow', 'Kanpur'
];

let currentCity = 'Pune'; // Default city

searchBtn.addEventListener('click', fetchWeather);
cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') fetchWeather();
});
refreshBtn.addEventListener('click', () => {
  const currentCity = cityInput.value.trim();
  if (currentCity) {
    fetchWeather();
  } else {
    loadDefaultWeather();
  }
});

commentForm.addEventListener('submit', handleCommentSubmit);
commentInput.addEventListener('input', updateCommentButton);

const comments = loadComments();
renderComments();
updateCommentButton();

// Load default weather for Pune and Indian cities weather on page load
loadDefaultWeather();
loadIndianCitiesWeather();

// Auto-refresh weather every 5 minutes
setInterval(() => {
  if (currentCity) {
    fetchWeatherData(currentCity).then(data => {
      displayWeather(data);
    }).catch(error => {
      console.error('Auto-refresh failed:', error);
    });
  }
}, 300000); // 5 minutes

async function loadIndianCitiesWeather() {
  citiesGrid.innerHTML = '<p class="loading-cities">Loading cities weather...</p>';
  
  const cityPromises = indianCities.map(city => fetchCityWeather(city));
  
  try {
    const citiesData = await Promise.allSettled(cityPromises);
    renderCitiesWeather(citiesData);
  } catch (error) {
    citiesGrid.innerHTML = '<p class="error-cities">Failed to load cities weather</p>';
  }
}

async function fetchCityWeather(city) {
  try {
    // Always use wttr.in for cities grid to avoid API key requirements
    const timestamp = Date.now();
    const api = WEATHER_APIS.wttr;
    const url = api.getUrl(city, timestamp);
    
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`wttr.in API returned ${response.status}`);
    }
    
    const data = await response.json();
    return { city, data };
  } catch (error) {
    // Return error data for failed cities
    return { 
      city, 
      data: null, 
      error: error.message 
    };
  }
}

function renderCitiesWeather(citiesData) {
  citiesGrid.innerHTML = '';
  
  citiesData.forEach(result => {
    if (result.status === 'fulfilled' && result.value.data && !result.value.error) {
      const { city, data } = result.value;
      const cityCard = createCityCard(city, data);
      citiesGrid.appendChild(cityCard);
    } else {
      // Handle both promise rejection and API errors
      const city = result.value?.city || result.reason?.message?.split('for ')[1] || 'Unknown City';
      const errorCard = document.createElement('div');
      errorCard.className = 'city-card error';
      errorCard.innerHTML = `
        <h4>${city}</h4>
        <p>Weather unavailable</p>
      `;
      citiesGrid.appendChild(errorCard);
    }
  });
}

function createCityCard(city, data) {
  const card = document.createElement('div');
  card.className = 'city-card';
  
  try {
    // Handle both wttr.in and OpenWeatherMap formats
    let temp, desc;
    
    if (data.current_condition && data.current_condition[0]) {
      // wttr.in format
      const current = data.current_condition[0];
      temp = current.temp_C || 'N/A';
      desc = current.weatherDesc ? current.weatherDesc[0].value : 'Unknown';
    } else if (data.temp_C !== undefined) {
      // OpenWeatherMap converted format
      temp = data.temp_C;
      desc = data.weatherDesc ? data.weatherDesc[0].value : 'Unknown';
    } else {
      throw new Error('Invalid data format');
    }
    
    const icon = getWeatherIcon(desc);
    
    card.innerHTML = `
      <h4>${city}</h4>
      <div class="city-temp">${temp}°C</div>
      <div class="city-desc">${icon} ${desc}</div>
    `;
  } catch (error) {
    console.error(`Error creating card for ${city}:`, error);
    card.innerHTML = `
      <h4>${city}</h4>
      <div class="city-temp">N/A°C</div>
      <div class="city-desc">⚠️ Data unavailable</div>
    `;
    card.classList.add('error');
  }
  
  card.addEventListener('click', () => {
    cityInput.value = city;
    fetchWeather();
  });
  
  return card;
}

function getWeatherIcon(description) {
  const desc = description.toLowerCase();
  if (desc.includes('sunny') || desc.includes('clear')) return '☀️';
  if (desc.includes('cloud')) return '☁️';
  if (desc.includes('rain')) return '🌧️';
  if (desc.includes('snow')) return '❄️';
  if (desc.includes('thunder')) return '⛈️';
  if (desc.includes('mist') || desc.includes('fog')) return '🌫️';
  return '🌤️';
}

async function loadDefaultWeather() {
  const defaultCity = 'Pune';
  cityInput.value = defaultCity; // Pre-fill the input
  currentCity = defaultCity; // Set global current city
  
  showLoading();

  try {
    const data = await fetchWeatherData(defaultCity);
    console.log('Default weather data for Pune:', data); // Debug logging
    displayWeather(data);
  } catch (error) {
    console.error('Error loading default weather:', error); // Debug logging
    showError(error.message);
  } finally {
    hideLoading();
  }
}

async function fetchWeather() {
  const city = cityInput.value.trim();

  if (!city) {
    showError('Please enter a city name');
    return;
  }

  currentCity = city; // Update global current city

  showLoading();

  try {
    const data = await fetchWeatherData(city);
    console.log('Weather data for', city, ':', data); // Debug logging
    displayWeather(data);
  } catch (error) {
    console.error('Error fetching weather:', error); // Debug logging
    showError(error.message);
  } finally {
    hideLoading();
  }
}

function displayWeather(data) {
  try {
    let current, area;
    
    // Handle different data formats
    if (data.current_condition && data.nearest_area) {
      // wttr.in format
      current = data.current_condition[0];
      area = data.nearest_area[0];
    } else if (data.temp_C !== undefined) {
      // OpenWeatherMap converted format
      current = {
        temp_C: data.temp_C,
        weatherDesc: data.weatherDesc,
        humidity: data.humidity,
        windspeedKmph: data.windspeedKmph,
        FeelsLikeC: data.FeelsLikeC,
        visibility: data.visibility
      };
      area = {
        areaName: data.areaName,
        country: data.country
      };
    } else {
      throw new Error('Invalid weather data format received');
    }

    // Validate required fields
    if (current.temp_C === undefined || !area.areaName || !area.country) {
      throw new Error('Missing required weather data fields: temp=' + current.temp_C);
    }

    cityName.textContent = `${area.areaName[0].value}, ${area.country[0].value}`;

    const now = new Date();
    const options = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    };
    dateTime.textContent = `Last updated: ${now.toLocaleDateString('en-US', options)}`;

    temperature.textContent = `${current.temp_C}°C`;
    weatherDescription.textContent = current.weatherDesc ? current.weatherDesc[0].value : 'Weather data unavailable';
    humidity.textContent = `${current.humidity || 'N/A'}%`;
    windSpeed.textContent = `${current.windspeedKmph || 'N/A'} km/h`;
    feelsLike.textContent = `${current.FeelsLikeC || 'N/A'}°C`;
    visibility.textContent = `${current.visibility || 'N/A'} km`;

    // Show API source
    const apiSourceElement = document.getElementById('apiSource');
    if (apiSourceElement) {
      const apiName = data.apiSource || 'unknown';
      apiSourceElement.textContent = apiName.toUpperCase();
    }

    weatherDisplay.classList.add('show');
    errorMsg.classList.remove('show');
  } catch (error) {
    console.error('Error displaying weather data:', error);
    showError('Failed to display weather data: ' + error.message);
  }
}

function showLoading() {
  loading.style.display = 'grid';
  weatherDisplay.classList.remove('show');
  errorMsg.classList.remove('show');
  searchBtn.disabled = true;
  searchBtn.textContent = 'Searching...';
}

function hideLoading() {
  loading.style.display = 'none';
  searchBtn.disabled = false;
  searchBtn.textContent = 'Search';
}

function showError(message) {
  if (errorMsg) {
    errorMsg.textContent = message;
    errorMsg.classList.add('show');
  } else {
    console.warn('Error message element not found:', message);
  }
  weatherDisplay.classList.remove('show');
}

function handleCommentSubmit(event) {
  event.preventDefault();
  addComment();
}

function addComment() {
  const text = commentInput.value.trim();
  if (!text) {
    showCommentError('Please enter a comment before posting.');
    return;
  }

  const newComment = {
    text,
    timestamp: new Date().toISOString(),
  };

  comments.unshift(newComment);
  saveComments();
  renderComments();

  commentInput.value = '';
  commentInput.focus();
  updateCommentButton();
  hideCommentError();
}

function showCommentError(message) {
  if (!commentError) return;
  commentError.textContent = message;
  commentError.classList.add('show');
}

function hideCommentError() {
  if (!commentError) return;
  commentError.textContent = '';
  commentError.classList.remove('show');
}

function updateCommentButton() {
  const isEmpty = commentInput.value.trim().length === 0;
  commentSubmitBtn.disabled = isEmpty;
  if (!isEmpty) hideCommentError();
}

function renderComments() {
  commentsList.innerHTML = '';

  if (comments.length === 0) {
    commentsList.innerHTML = '<p class="no-comments">No comments yet. Be the first to post!</p>';
    return;
  }

  comments.forEach((comment, index) => {
    const commentItem = document.createElement('div');
    commentItem.className = 'comment-item';

    const commentText = document.createElement('p');
    commentText.className = 'comment-text';
    commentText.textContent = comment.text;

    const commentMeta = document.createElement('div');
    commentMeta.className = 'comment-meta';
    commentMeta.textContent = new Date(comment.timestamp).toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'delete-comment-btn';
    deleteBtn.textContent = 'Delete';
    deleteBtn.setAttribute('data-index', index);
    deleteBtn.addEventListener('click', () => deleteComment(index));

    const commentHeader = document.createElement('div');
    commentHeader.className = 'comment-header';
    commentHeader.appendChild(commentMeta);
    commentHeader.appendChild(deleteBtn);

    commentItem.append(commentText, commentHeader);
    commentsList.appendChild(commentItem);
  });
}

function deleteComment(index) {
  if (confirm('Are you sure you want to delete this comment?')) {
    comments.splice(index, 1);
    saveComments();
    renderComments();
  }
}

function saveComments() {
  localStorage.setItem(COMMENTS_KEY, JSON.stringify(comments));
}

function loadComments() {
  const saved = localStorage.getItem(COMMENTS_KEY);
  if (!saved) return [];

  try {
    return JSON.parse(saved);
  } catch (error) {
    return [];
  }
}
