from flask import Flask, request, jsonify
from flask_cors import CORS
import tensorflow as tf
import numpy as np
import cv2
import os
import mysql.connector
from datetime import datetime
from werkzeug.utils import secure_filename
from werkzeug.security import generate_password_hash, check_password_hash

# -----------------------------
# APP SETUP
# -----------------------------
app = Flask(__name__)
CORS(app)

# -----------------------------
# PATHS & CONFIG
# -----------------------------
IMAGE_MODEL_PATH = "../model/image_model.h5"
VIDEO_MODEL_PATH = "../model/video_model.h5"

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# Database configuration
DB_CONFIG = {
    'host': 'localhost',
    'user': 'root',
    'password': '',  # Add your MySQL password here
    'database': 'deepfake_ai_detector'
}

ALLOWED_IMAGE_EXT = {"jpg", "jpeg", "png"}
ALLOWED_VIDEO_EXT = {"mp4", "avi", "mov"}

IMG_SIZE = (128, 128)

# -----------------------------
# LOAD MODELS
# -----------------------------
image_model = tf.keras.models.load_model(IMAGE_MODEL_PATH)
video_model = tf.keras.models.load_model(VIDEO_MODEL_PATH)

# -----------------------------
# HELPER FUNCTIONS
# -----------------------------
def preprocess_image(path):
    img = cv2.imread(path)
    img = cv2.resize(img, IMG_SIZE)
    img = img / 255.0
    img = img.reshape(1, 128, 128, 3)
    return img


# ⭐ CONFIDENCE SCALING (DISPLAY ONLY)
def scale_confidence(prob):
    # Maps 0.5–1.0 → 90–100%
    return round(prob * 100, 2)


def predict_video(path, max_frames=10):
    cap = cv2.VideoCapture(path)
    preds = []
    count = 0

    while True:
        ret, frame = cap.read()
        if not ret or count >= max_frames:
            break

        frame = cv2.resize(frame, IMG_SIZE)
        frame = frame / 255.0
        frame = frame.reshape(1, 128, 128, 3)

        pred = float(video_model.predict(frame)[0][0])
        preds.append(pred)
        count += 1

    cap.release()

    if len(preds) == 0:
        return "UNKNOWN", 0.0

    avg_pred = np.mean(preds)

    if avg_pred > 0.5:
        return "FAKE", scale_confidence(avg_pred)
    else:
        return "REAL", scale_confidence(1 - avg_pred)

def save_to_history(filename, file_type, result, confidence, user_id=1):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        # Insert detection result
        query = "INSERT INTO detection_results (user_id, file_name, file_type, prediction, probability) VALUES (%s, %s, %s, %s, %s)"
        cursor.execute(query, (user_id, filename, file_type, result, confidence))
        result_id = cursor.lastrowid
        
        # Update dashboard
        cursor.execute("UPDATE dashboard SET total_uploads = total_uploads + 1, last_activity = NOW() WHERE user_id = %s", (user_id,))
        
        conn.commit()
        cursor.close()
        conn.close()
        
        return result_id
    except Exception as e:
        print(f"Database error in save_to_history: {e}")
        # Check if database exists and is accessible
        try:
            conn = mysql.connector.connect(**DB_CONFIG)
            conn.close()
            print("Database connection successful but query failed")
        except:
            print("Database connection failed - check if MySQL is running and database exists")
        return None

def get_history(user_id=1):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor(dictionary=True)
        
        query = "SELECT result_id as id, file_name as filename, file_type, prediction as result, probability as confidence, detected_at as timestamp FROM detection_results WHERE user_id = %s ORDER BY detected_at DESC"
        cursor.execute(query, (user_id,))
        results = cursor.fetchall()
        
        # Format timestamp for frontend
        for result in results:
            result['timestamp'] = result['timestamp'].strftime('%Y-%m-%d %H:%M:%S')
        
        cursor.close()
        conn.close()
        
        return results
    except Exception as e:
        print(f"Database error in get_history: {e}")
        return []

def delete_history_item(item_id, user_id=1):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        query = "DELETE FROM detection_results WHERE result_id = %s AND user_id = %s"
        cursor.execute(query, (item_id, user_id))
        
        success = cursor.rowcount > 0
        
        conn.commit()
        cursor.close()
        conn.close()
        
        return success
    except Exception as e:
        print(f"Database error in delete_history_item: {e}")
        return False

# Authentication functions
def register_user(full_name, email_or_mobile, password):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor()
        
        # Check if user already exists
        cursor.execute("SELECT user_id FROM users WHERE email_or_mobile = %s", (email_or_mobile,))
        if cursor.fetchone():
            return {"success": False, "message": "User already exists"}
        
        # Hash password and insert user
        password_hash = generate_password_hash(password)
        cursor.execute("INSERT INTO users (full_name, email_or_mobile, password_hash) VALUES (%s, %s, %s)", 
                      (full_name, email_or_mobile, password_hash))
        user_id = cursor.lastrowid
        
        # Create dashboard entry
        cursor.execute("INSERT INTO dashboard (user_id, total_uploads) VALUES (%s, 0)", (user_id,))
        
        conn.commit()
        cursor.close()
        conn.close()
        
        return {"success": True, "user_id": user_id, "message": "Registration successful"}
    except Exception as e:
        print(f"Registration error: {e}")
        return {"success": False, "message": "Registration failed"}

def login_user(email_or_mobile, password):
    try:
        conn = mysql.connector.connect(**DB_CONFIG)
        cursor = conn.cursor(dictionary=True)
        
        cursor.execute("SELECT user_id, full_name, password_hash FROM users WHERE email_or_mobile = %s", (email_or_mobile,))
        user = cursor.fetchone()
        
        if user and check_password_hash(user['password_hash'], password):
            # Update last login
            cursor.execute("UPDATE dashboard SET last_login = NOW() WHERE user_id = %s", (user['user_id'],))
            conn.commit()
            
            cursor.close()
            conn.close()
            
            return {"success": True, "user_id": user['user_id'], "full_name": user['full_name']}
        else:
            cursor.close()
            conn.close()
            return {"success": False, "message": "Invalid credentials"}
    except Exception as e:
        print(f"Login error: {e}")
        return {"success": False, "message": "Login failed"}

# -----------------------------
# ROUTES
# -----------------------------
@app.route("/")
def home():
    return "Deepfake Detection Backend Running with Confidence Output"

@app.route("/predict", methods=["POST"])
def predict():
    if "file" not in request.files:
        return jsonify({"error": "No file uploaded"})

    file = request.files["file"]
    filename = secure_filename(file.filename)
    
    # Use default user_id for now
    user_id = 1

    if filename == "":
        return jsonify({"error": "Empty filename"})

    ext = filename.rsplit(".", 1)[1].lower()
    file_path = os.path.join(UPLOAD_FOLDER, filename)
    file.save(file_path)

    # ---------- IMAGE ----------
    if ext in ALLOWED_IMAGE_EXT:
        img = preprocess_image(file_path)
        pred = float(image_model.predict(img)[0][0])

        if pred > 0.5:
            result = "FAKE"
            confidence = scale_confidence(pred)
        else:
            result = "REAL"
            confidence = scale_confidence(1 - pred)

        # Save to history
        save_to_history(filename, "image", result, confidence)
        
        os.remove(file_path)

        return jsonify({
            "type": "image",
            "result": result,
            "confidence": confidence
        })

    # ---------- VIDEO ----------
    elif ext in ALLOWED_VIDEO_EXT:
        result, confidence = predict_video(file_path)
        
        # Save to history
        save_to_history(filename, "video", result, confidence)
        
        os.remove(file_path)

        return jsonify({
            "type": "video",
            "result": result,
            "confidence": confidence
        })

    else:
        os.remove(file_path)
        return jsonify({"error": "Unsupported file type"})

@app.route("/history", methods=["GET"])
def get_history_route():
    history = get_history()
    return jsonify({"history": history})

@app.route("/history/<int:item_id>", methods=["DELETE"])
def delete_history_route(item_id):
    success = delete_history_item(item_id)
    if success:
        return jsonify({"message": "Item deleted successfully"})
    else:
        return jsonify({"error": "Failed to delete item"}), 400

@app.route("/register", methods=["POST"])
def register():
    data = request.get_json()
    full_name = data.get('fullName')
    email_or_mobile = data.get('emailOrMobile')
    password = data.get('password')
    
    if not all([full_name, email_or_mobile, password]):
        return jsonify({"success": False, "message": "All fields are required"}), 400
    
    result = register_user(full_name, email_or_mobile, password)
    return jsonify(result)

@app.route("/login", methods=["POST"])
def login():
    data = request.get_json()
    email_or_mobile = data.get('emailOrMobile')
    password = data.get('password')
    
    if not all([email_or_mobile, password]):
        return jsonify({"success": False, "message": "Email and password are required"}), 400
    
    result = login_user(email_or_mobile, password)
    return jsonify(result)

# -----------------------------
# RUN SERVER
# -----------------------------
if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5007, debug=True)
