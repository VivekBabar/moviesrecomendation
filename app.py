from flask import Flask, render_template, request, jsonify
import pickle
import pandas as pd

app = Flask(__name__)

# Load pickle files
movies = pickle.load(open("movies.pkl", "rb"))
similarity = pickle.load(open("similarity.pkl", "rb"))
posters = pickle.load(open("posters.pkl", "rb"))

# Add fallback for missing posters keys or default formats
if not isinstance(posters, dict):
    posters = {}

def recommend(movie, count=10):
    # Find matching movie title case-insensitively
    matches = movies[movies['title'].str.lower() == movie.lower()]
    if matches.empty:
        return [], [], []
        
    index = matches.index[0]

    distances = sorted(list(enumerate(similarity[index])),
                       reverse=True,
                       key=lambda x: x[1])

    names = []
    poster_list = []
    ids = []
    # Get up to count recommendations (distances[0] is the selected movie)
    for i in distances[1:count + 1]:
        movie_row = movies.iloc[i[0]]
        movie_name = movie_row.title
        names.append(movie_name)
        
        # Get poster or generate a styled placeholder
        p_url = posters.get(movie_name)
        if not p_url:
            p_url = f"https://placehold.co/300x450/111111/ffffff/png?text={movie_name.replace(' ','%20')}"
        poster_list.append(p_url)
        ids.append(int(movie_row.movie_id))

    return names, poster_list, ids


@app.route("/")
def home():
    # Render template (movies variable is still supplied to avoid breaking old page if cached,
    # but the frontend SPA will load via JSON APIs dynamically).
    return render_template("index.html", movies=movies['title'].values)


@app.route("/api/movies")
def api_movies():
    # Return list of movie titles and IDs for client-side search autocomplete
    movies_list = []
    for idx, row in movies.iterrows():
        movies_list.append({
            "id": int(row['movie_id']),
            "title": str(row['title'])
        })
    return jsonify(movies_list)


@app.route("/api/recommend", methods=["POST"])
def api_recommend():
    data = request.json or {}
    movie_title = data.get("movie")
    count = int(data.get("count", 10))

    if not movie_title:
        return jsonify({"error": "No movie selected"}), 400

    # Find matches case-insensitively
    matches = movies[movies['title'].str.lower() == movie_title.lower()]
    if matches.empty:
        return jsonify({"error": f"Movie '{movie_title}' not found in database"}), 404

    target_title = matches.iloc[0]['title']
    names, posters_list, ids = recommend(target_title, count)

    # Get full details of recommended movies
    recommendations = []
    for i in range(len(names)):
        movie_row = movies[movies['title'] == names[i]].iloc[0]
        recommendations.append({
            "id": ids[i],
            "title": names[i],
            "poster_url": posters_list[i],
            "cast": movie_row.get("cast", ""),
            "crew": movie_row.get("crew", "")
        })

    # Get details for selected movie itself
    selected_row = matches.iloc[0]
    selected_details = {
        "id": int(selected_row.movie_id),
        "title": selected_row.title,
        "poster_url": posters.get(selected_row.title, f"https://placehold.co/300x450/111111/ffffff/png?text={selected_row.title.replace(' ','%20')}"),
        "cast": selected_row.get("cast", ""),
        "crew": selected_row.get("crew", ""),
        "tags": selected_row.get("tags", "")
    }

    return jsonify({
        "selected_movie": selected_details,
        "recommendations": recommendations
    })


@app.route("/recommend", methods=["POST"])
def recommend_movies_fallback():
    # Legacy form route support
    movie = request.form.get("movie")
    names, posters_list, _ = recommend(movie)
    return render_template(
        "index.html",
        movies=movies['title'].values,
        selected_movie=movie,
        names=names,
        posters=posters_list
    )


if __name__ == "__main__":
    app.run(debug=True)
