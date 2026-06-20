import pickle

posters = {}

for movie in movies['title']:
    posters[movie] = f"https://placehold.co/300x450/111111/ffffff/png?text={movie.replace(' ','%20')}"

pickle.dump(posters, open("posters.pkl", "wb"))

print("Posters generated!")