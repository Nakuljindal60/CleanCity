
// In-memory storage for complaints
let complaints = [];
let complaintIdCounter = 1;

// Initialize the app
document.addEventListener('DOMContentLoaded', function () {
    loadSampleData();
    updateDashboard();
    displayComplaints();
});

// Tab switching functionality
function showTab(tabName) {
    // Hide all tab contents
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.remove('active');
    });

    // Remove active class from all tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.remove('active');
    });

    // Show selected tab content
    document.getElementById(tabName).classList.add('active');

    // Add active class to clicked tab
    event.target.classList.add('active');
}


// Get user's location with high accuracy
function getLocation() {
    if (navigator.geolocation) {
        console.log("Geolocation is supported");
        
        // Show loading message
        showNotification('📍 Getting your precise location... This may take a moment.', 'success');
        
        // First attempt with high accuracy
        navigator.geolocation.getCurrentPosition(
            async function (position) {
                await processLocation(position);
            }, 
            function (error) {
                console.log("High accuracy failed, trying standard accuracy...");
                // Fallback to standard accuracy if high accuracy fails
                navigator.geolocation.getCurrentPosition(
                    async function (position) {
                        await processLocation(position);
                    },
                    function (finalError) {
                        handleLocationError(finalError);
                    },
                    {
                        enableHighAccuracy: false,
                        timeout: 15000,
                        maximumAge: 300000
                    }
                );
            }, 
            {
                enableHighAccuracy: true,  // Use GPS for better accuracy
                timeout: 45000,           // Longer timeout for GPS
                maximumAge: 0             // Always get fresh location data
            }
        );
    } else {
        showNotification('❌ Geolocation is not supported by this browser.', 'error');
    }
}

// Process the location data
async function processLocation(position) {
    console.log("Position obtained:", position);
    const lat = position.coords.latitude;
    const lon = position.coords.longitude;
    const accuracy = position.coords.accuracy;
    
    console.log(`GPS accuracy: ${accuracy} meters`);
    
    // Show accuracy info to user
    if (accuracy > 100) {
        showNotification(`⚠️ Location accuracy: ${Math.round(accuracy)}m. Address may be approximate.`, 'warning');
    }

    try {
        // Use our secure backend geocoding endpoint
        const response = await fetch('/geocode', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ lat, lon })
        });

        const data = await response.json();

        if (data.success) {
            document.getElementById('address').value = data.address;

            const locationInfo = document.getElementById('locationInfo');
            const locationText = document.getElementById('locationText');
            
            let locationDetails = `Latitude: ${lat.toFixed(6)}, Longitude: ${lon.toFixed(6)}`;
            
            locationText.textContent = locationDetails;
            locationInfo.style.display = 'block';
            
            showNotification('✅ Location detected successfully! Please verify the address is correct.', 'success');
        } else {
            throw new Error(data.error || 'Geocoding failed');
        }
    } catch (error) {
        console.error('Geocoding error:', error);
        document.getElementById('address').value = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
        showNotification('⚠️ Location found, but address lookup failed. Coordinates filled instead.', 'warning');
    }
}

// Handle location errors
function handleLocationError(error) {
    console.error('Geolocation error:', error);
    let errorMessage = '';
    
    switch(error.code) {
        case error.PERMISSION_DENIED:
            errorMessage = '❌ Location access denied. Please allow location permissions and try again.';
            break;
        case error.POSITION_UNAVAILABLE:
            errorMessage = '❌ Location information unavailable. Check your GPS/WiFi connection.';
            break;
        case error.TIMEOUT:
            errorMessage = '❌ Location request timed out. Please try again.';
            break;
        default:
            errorMessage = '❌ An unknown geolocation error occurred.';
            break;
    }
    
    showNotification(errorMessage, 'error');
}

// Fallback when geolocation is not supported
function handleUnsupportedGeolocation() {
    console.error('Geolocation not supported');
    showNotification('❌ Geolocation is not supported by this browser. Please enter address manually.', 'error');
}

// Preview uploaded image
function previewImage(input) {
    if (input.files && input.files[0]) {
        const reader = new FileReader();
        reader.onload = function (e) {
            const preview = document.getElementById('imagePreview');
            const img = document.getElementById('previewImg');
            img.src = e.target.result;
            preview.style.display = 'block';

            // Use Gemini API for actual image categorization
            analyzeImageWithGemini(e.target.result);
        };
        reader.readAsDataURL(input.files[0]);
    }

}

// Add camera capture functionality
document.addEventListener('DOMContentLoaded', function () {
    // Add a "Capture Photo" button after the file input
    const fileInputWrapper = document.querySelector('.file-input-wrapper');
    if (fileInputWrapper) {
        const captureBtn = document.createElement('button');
        captureBtn.type = 'button';
        captureBtn.textContent = '📸 Capture Photo';
        captureBtn.style.cssText = 'margin-top:10px; padding:10px 15px; background:#2196f3; color:white; border:none; border-radius:8px; cursor:pointer;';
        captureBtn.onclick = function () {
            // Create a hidden file input for camera capture
            let cameraInput = document.getElementById('cameraInput');
            if (!cameraInput) {
                cameraInput = document.createElement('input');
                cameraInput.type = 'file';
                cameraInput.accept = 'image/*';
                cameraInput.capture = 'environment';
                cameraInput.id = 'cameraInput';
                cameraInput.style.display = 'none';
                document.body.appendChild(cameraInput);
                cameraInput.addEventListener('change', function () {
                    previewImage(cameraInput);
                });
            }
            cameraInput.click();
        };
        fileInputWrapper.appendChild(captureBtn);
    }
});
// Submit complaint form
document.getElementById('reportForm').addEventListener('submit', function (e) {
    e.preventDefault();


    // Show alert when submit button is clicked
    alert('Processing your complaint submission...');

    const formData = {
        id: complaintIdCounter++,
        type: document.getElementById('issueType').value,
        description: document.getElementById('description').value,
        address: document.getElementById('address').value,
        priority: document.getElementById('priority').value,
        status: 'pending',
        dateSubmitted: new Date().toLocaleDateString(),
        photo: document.getElementById('photo').files[0] ? 'Photo uploaded' : 'No photo'
    };

    complaints.push(formData);

    // Show success message
    const successMsg = document.createElement('div');
    successMsg.style.cssText = 'position: fixed; top: 20px; right: 20px; background: #4caf50; color: white; padding: 15px; border-radius: 8px; z-index: 1000; box-shadow: 0 4px 8px rgba(0,0,0,0.2);';
    successMsg.innerHTML = '✅ Complaint submitted successfully! ID: #' + formData.id;
    document.body.appendChild(successMsg);
    setTimeout(() => successMsg.remove(), 4000);

    // Reset form
    this.reset();
    document.getElementById('imagePreview').style.display = 'none';
    document.getElementById('locationInfo').style.display = 'none';

    // Update dashboard and complaints display
    updateDashboard();
    displayComplaints();
});

// Load sample data
function loadSampleData() {
    const sampleComplaints = [
        {
            id: 1,
            type: 'delayed-pickup',
            description: 'Garbage hasn\'t been collected for 3 days on our street',
            address: '123 Main Street, Downtown',
            priority: 'high',
            status: 'in-progress',
            dateSubmitted: '2025-07-10',
            photo: 'Photo uploaded'
        },
        {
            id: 2,
            type: 'overflowing-bins',
            description: 'Public bins are overflowing near the park',
            address: '456 Park Avenue, Midtown',
            priority: 'medium',
            status: 'resolved',
            dateSubmitted: '2025-07-09',
            photo: 'Photo uploaded'
        },
        {
            id: 3,
            type: 'illegal-dumping',
            description: 'Someone dumped furniture on the sidewalk',
            address: '789 Side Street, Suburbs',
            priority: 'high',
            status: 'pending',
            dateSubmitted: '2025-07-11',
            photo: 'No photo'
        }
    ];

    complaints = sampleComplaints;
    complaintIdCounter = 4;
}

// Update dashboard statistics
function updateDashboard() {
    const total = complaints.length;
    const pending = complaints.filter(c => c.status === 'pending').length;
    const resolved = complaints.filter(c => c.status === 'resolved').length;
    const avgResponse = Math.floor(Math.random() * 3) + 1; // Mock calculation

    document.getElementById('totalComplaints').textContent = total;
    document.getElementById('pendingComplaints').textContent = pending;
    document.getElementById('resolvedComplaints').textContent = resolved;
    document.getElementById('avgResponseTime').textContent = avgResponse;
}

// Display complaints in tracking section
function displayComplaints() {
    const container = document.getElementById('complaintsContainer');
    container.innerHTML = '';

    if (complaints.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #666; font-style: italic;">No complaints submitted yet.</p>';
        return;
    }

    complaints.forEach(complaint => {
        const card = document.createElement('div');
        card.className = 'complaint-card';
        card.innerHTML = `
            <h4>🆔 Complaint #${complaint.id} <span class="status-badge status-${complaint.status}">${complaint.status.toUpperCase()}</span></h4>
            <p><strong>Type:</strong> ${complaint.type.replace('-', ' ').toUpperCase()}</p>
            <p><strong>Description:</strong> ${complaint.description}</p>
            <p><strong>Address:</strong> ${complaint.address}</p>
            <p><strong>Priority:</strong> ${complaint.priority.toUpperCase()}</p>
            <p><strong>Date:</strong> ${complaint.dateSubmitted}</p>
            <p><strong>Photo:</strong> ${complaint.photo}</p>
        `;
        container.appendChild(card);
    });
}
// Analyze image with Gemini API
async function analyzeImageWithGemini(imageDataUrl) {
    try {
        // Use our secure backend image analysis endpoint
        const response = await fetch('/analyze-image', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ image: imageDataUrl })
        });

        const data = await response.json();

        if (data.success && data.category) {
            document.getElementById('issueType').value = data.category;
            showNotification('🤖 ' + data.message, 'success');
        } else {
            showNotification('🤖 ' + (data.message || 'Could not analyze image automatically. Please select category manually.'), 'warning');
        }

    } catch (error) {
        console.error('Error analyzing image:', error);
        showNotification('⚠️ Could not analyze image automatically. Please select category manually.', 'error');
    }
}

// Helper function to show notifications
function showNotification(message, type = 'success') {
    const notification = document.createElement('div');
    const bgColor = type === 'success' ? '#4caf50' : type === 'warning' ? '#ff9800' : '#f44336';
    notification.style.cssText = `position: fixed; top: 20px; right: 20px; background: ${bgColor}; color: white; padding: 15px; border-radius: 8px; z-index: 1000; box-shadow: 0 4px 8px rgba(0,0,0,0.2); max-width: 300px;`;
    notification.innerHTML = message;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
}
