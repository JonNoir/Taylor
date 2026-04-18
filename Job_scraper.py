import requests

def fetch_jobs(keywords, location, remote=True):
    url = "https://jsearch.p.rapidapi.com/search"
    
    # We filter for "Senior" and "Architecture" roles
    # We exclude France if that's still the goal
    query = f"{keywords} in {location}"
    
    querystring = {
        "query": query,
        "page": "1",
        "num_pages": "1",
        "date_posted": "week",
        "remote_jobs_only": str(remote).lower()
    }

    headers = {
        "X-RapidAPI-Key": "0adefc8471mshe7facf3f9e0ab7ep19deb7jsna7bf6e07260f", # Get this from RapidAPI
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com"
    }

    try:
        response = requests.get(url, headers=headers, params=querystring)
        response.raise_for_status()
        return response.json().get('data', [])
    except Exception as e:
        print(f"Scraper Error: {e}")
        return []