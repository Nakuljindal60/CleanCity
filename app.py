from flask import Flask, render_template_string, request, jsonify, send_from_directory
import requests
import os
import dotenv

# Load environment variables from .env file in config directory
dotenv.load_dotenv(os.path.join('config', '.env'))

# Get API keys from environment variables
API_KEY = os.getenv('API_KEY')
GOOGLE_MAPS_API_KEY = os.getenv('GOOGLE_MAPS_API_KEY')

app = Flask(__name__)

# Load your HTML file
with open("./templates/index.html", "r", encoding="utf-8") as f:
    html_content = f.read()

@app.route("/")
def index():
    # Inject API key into the HTML (e.g., as a JS variable)
    injected_html = html_content.replace(
        "<!--API_KEY_PLACEHOLDER-->",
        f"<script>window.API_KEY = '{API_KEY}';</script>"
    )
    return render_template_string(injected_html)

@app.route('/<path:filename>')
def serve_static(filename):
    """Serve static files like CSS, JS, images"""
    return send_from_directory('.', filename)

@app.route("/geocode", methods=["POST"])
def geocode():
    """Convert latitude/longitude to human-readable address"""
    try:
        data = request.get_json()
        lat = data.get('lat')
        lon = data.get('lon')
        
        print(f"Received coordinates: lat={lat}, lon={lon}")  # Debug log
        
        if not lat or not lon:
            return jsonify({'error': 'Latitude and longitude are required'}), 400
        
        # Try Google Maps Geocoding API first (with detailed address types)
        geocode_url = f"https://maps.googleapis.com/maps/api/geocode/json?latlng={lat},{lon}&key={GOOGLE_MAPS_API_KEY}&result_type=street_address|premise|neighborhood"
        
        print(f"Calling Geocoding API...")  # Debug log (API key hidden for security)
        
        response = requests.get(geocode_url)
        geocode_data = response.json()
        
        print(f"Geocoding API response: {geocode_data}")  # Debug log
        
        if geocode_data.get('status') == 'OK' and geocode_data.get('results'):
            # Try to get the most specific address
            best_result = None
            for result in geocode_data['results']:
                # Prefer results with street addresses
                if any('street_number' in component['types'] for component in result.get('address_components', [])):
                    best_result = result
                    break
            
            if not best_result:
                best_result = geocode_data['results'][0]  # Fallback to first result
            
            address = best_result['formatted_address']
            print(f"Successfully geocoded to: {address}")  # Debug log
            return jsonify({
                'success': True,
                'address': address,
                'coordinates': {'lat': lat, 'lon': lon}
            })
        
        # If Google Maps fails (billing issue), try free alternative
        print(f"Google Maps failed with status: {geocode_data.get('status')}")
        print("Trying free alternative geocoding service...")
        
        # Try OpenStreetMap Nominatim with multiple precision levels
        try:
            # First try with high precision (zoom 18)
            nominatim_url = f"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lon}&zoom=18&addressdetails=1&extratags=1&namedetails=1"
            
            headers = {
                'User-Agent': 'CleanCity-App/1.0 (waste-reporting-app)',
                'Accept-Language': 'en'  # Prefer English results
            }
            
            osm_response = requests.get(nominatim_url, headers=headers)
            osm_data = osm_response.json()
            
            print(f"OpenStreetMap response: {osm_data}")  # Debug log
            
            if osm_data and 'display_name' in osm_data:
                # Try to construct a better address from components
                address_parts = []
                addr = osm_data.get('address', {})
                
                # Build address prioritizing accuracy: house_number + road first
                house_and_road = ""
                if addr.get('house_number') and addr.get('road'):
                    house_and_road = f"{addr['house_number']} {addr['road']}"
                elif addr.get('road'):
                    house_and_road = addr['road']
                elif addr.get('pedestrian'):  # Sometimes roads are classified as pedestrian
                    house_and_road = addr['pedestrian']
                elif addr.get('path'):
                    house_and_road = addr['path']
                
                if house_and_road:
                    address_parts.append(house_and_road)
                
                # Add neighborhood/area
                if addr.get('neighbourhood'):
                    address_parts.append(addr['neighbourhood'])
                elif addr.get('suburb'):
                    address_parts.append(addr['suburb'])
                elif addr.get('quarter'):
                    address_parts.append(addr['quarter'])
                elif addr.get('residential'):
                    address_parts.append(addr['residential'])
                
                # Add city
                if addr.get('city'):
                    address_parts.append(addr['city'])
                elif addr.get('town'):
                    address_parts.append(addr['town'])
                elif addr.get('village'):
                    address_parts.append(addr['village'])
                elif addr.get('municipality'):
                    address_parts.append(addr['municipality'])
                
                # Add state/region
                if addr.get('state'):
                    address_parts.append(addr['state'])
                elif addr.get('region'):
                    address_parts.append(addr['region'])
                
                # Add postal code
                if addr.get('postcode'):
                    address_parts.append(addr['postcode'])
                
                # If we couldn't build a good address, try lower zoom level
                if len(address_parts) < 2:
                    print("Trying lower precision geocoding...")
                    nominatim_url_low = f"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lon}&zoom=16&addressdetails=1"
                    osm_response_low = requests.get(nominatim_url_low, headers=headers)
                    osm_data_low = osm_response_low.json()
                    
                    if osm_data_low and 'display_name' in osm_data_low:
                        osm_data = osm_data_low
                        addr = osm_data.get('address', {})
                        # Rebuild address parts with lower precision data
                        address_parts = []
                        if addr.get('road'):
                            address_parts.append(addr['road'])
                        if addr.get('neighbourhood') or addr.get('suburb'):
                            address_parts.append(addr.get('neighbourhood') or addr.get('suburb'))
                        if addr.get('city') or addr.get('town'):
                            address_parts.append(addr.get('city') or addr.get('town'))
                        if addr.get('state'):
                            address_parts.append(addr['state'])
                
                # Use constructed address if we have good components, otherwise use display_name
                if len(address_parts) >= 2:
                    address = ', '.join(address_parts)
                else:
                    # Clean up the display_name by removing unnecessary details
                    address = osm_data['display_name']
                    # Remove country and very specific details to make it cleaner
                    address_split = address.split(', ')
                    # Keep first 4-5 parts (usually covers street, area, city, state)
                    if len(address_split) > 5:
                        address = ', '.join(address_split[:5])
                
                print(f"Successfully geocoded with OpenStreetMap: {address}")
                return jsonify({
                    'success': True,
                    'address': address,
                    'coordinates': {'lat': lat, 'lon': lon}
                })
        except Exception as osm_error:
            print(f"OpenStreetMap geocoding also failed: {osm_error}")
        
        # Final fallback to coordinates
        error_msg = geocode_data.get('error_message', 'Unknown error')
        print(f"Error details: {error_msg}")  # Debug log
        
        return jsonify({
            'success': True,
            'address': f"📍 {lat:.4f}, {lon:.4f} (Location detected, but address lookup requires billing)",
            'coordinates': {'lat': lat, 'lon': lon},
            'warning': f"Geocoding requires billing. Enable billing for detailed addresses."
        })
            
    except Exception as e:
        print(f"Exception in geocode: {str(e)}")  # Debug log
        return jsonify({
            'success': False,
            'error': str(e),
            'address': f"{lat}, {lon}" if 'lat' in locals() and 'lon' in locals() else 'Unknown location'
        }), 500
@app.route("/analyze-image", methods=["POST"])
def analyze_image():
    """Analyze image with Gemini API to categorize waste issues"""
    try:
        data = request.get_json()
        image_data = data.get('image')
        
        if not image_data:
            return jsonify({'error': 'Image data is required'}), 400
        
        # Remove data URL prefix if present
        if ',' in image_data:
            base64_image = image_data.split(',')[1]
        else:
            base64_image = image_data

        # Prepare Gemini API request
        gemini_url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key={API_KEY}"
        
        request_body = {
            "contents": [{
                "parts": [
                    {
                        "text": """Look at this image and identify the waste/garbage issue. You must respond with EXACTLY ONE of these category names (copy exactly):

delayed-pickup
missed-pickup
overflowing-bins
illegal-dumping
damaged-bins
recycling-issue
other

Category definitions:
- delayed-pickup: Accumulated garbage that should have been collected (bags piling up on collection day)
- missed-pickup: Garbage left behind after collection trucks passed
- overflowing-bins: Trash cans, dumpsters, or bins that are overfull with waste spilling out
- illegal-dumping: Large items dumped improperly (furniture, appliances, construction materials)
- damaged-bins: Broken, cracked, or damaged trash containers
- recycling-issue: Problems with recycling collection or sorting
- other: Any waste issue that doesn't fit the above categories

Respond with ONLY the category name. No explanation, no punctuation, no extra text."""
                    },
                    {
                        "inline_data": {
                            "mime_type": "image/jpeg",
                            "data": base64_image
                        }
                    }
                ]
            }]
        }

        response = requests.post(
            gemini_url,
            headers={'Content-Type': 'application/json'},
            json=request_body
        )

        if not response.ok:
            print(f"Gemini API HTTP error: {response.status_code}, {response.text}")  # Debug log
            return jsonify({
                'success': False,
                'error': f'Gemini API error: {response.status_code}'
            }), 500

        gemini_data = response.json()
        print(f"Full Gemini API response: {gemini_data}")  # Debug log
        
        if gemini_data.get('candidates') and gemini_data['candidates'][0].get('content'):
            detected_text = gemini_data['candidates'][0]['content']['parts'][0]['text']
            print(f"Raw AI response text: '{detected_text}'")  # Debug log
            
            detected_category = detected_text.strip().lower()
            print(f"Processed category: '{detected_category}'")  # Debug log
            
            # Validate category
            valid_categories = ['delayed-pickup', 'missed-pickup', 'overflowing-bins', 'illegal-dumping', 'damaged-bins', 'recycling-issue', 'other']
            
            if detected_category in valid_categories:
                print(f"✅ Valid category detected: {detected_category}")  # Debug log
                return jsonify({
                    'success': True,
                    'category': detected_category,
                    'message': 'AI successfully detected issue type from image!'
                })
            else:
                print(f"❌ Invalid category '{detected_category}', not in valid list: {valid_categories}")  # Debug log
                return jsonify({
                    'success': False,
                    'category': None,
                    'message': f'AI detected "{detected_text}" but couldn\'t match to a valid category. Please select manually.'
                })
        else:
            print(f"❌ No valid content in Gemini response")  # Debug log
            return jsonify({
                'success': False,
                'error': 'Invalid response format from Gemini API'
            }), 500

    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500
if __name__ == "__main__":
    app.run(debug=True)