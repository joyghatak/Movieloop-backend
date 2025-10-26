// --- 1. SETUP & CONFIGURATION ---
const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const cors = require('cors'); // NEW: Import CORS

// NOTE: Using the user-provided connection string.
const MONGODB_URI = "mongodb+srv://joyghatak28_db_user:BSTpplNQyeYgEafS@joy.azszqba.mongodb.net/";

const app = express();
const PORT = 5500;

// NEW: Use CORS middleware to allow requests from the browser, 
// including those from 127.0.0.1, preventing the network error.
app.use(cors()); 

app.use(express.json());
// Serve frontend files from the current directory
app.use(express.static('./'));

// --- 2. MONGOOSE SCHEMAS & MODELS ---

const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    email: { type: String }, 
});
const User = mongoose.model('User', UserSchema);

const MovieSchema = new mongoose.Schema({
    title: String,
    showtime: String,
    availableSeats: Number,
    price: Number, 
});
const Movie = mongoose.model('Movie', MovieSchema);

const BookingSchema = new mongoose.Schema({
    username: { type: String, required: true },
    movieId: { type: mongoose.Schema.Types.ObjectId, ref: 'Movie', required: true },
    seats: { type: Number, required: true },
    bookingDate: { type: Date, default: Date.now },
});
const Booking = mongoose.model('Booking', BookingSchema);


// --- INITIALIZER FUNCTION ---
const initializeMovies = async () => {
    const movieData = [
        { title: 'War 2', showtime: '10:00 AM', availableSeats: 50, price: 220 },
        { title: 'Coolie', showtime: '01:30 PM', availableSeats: 35, price: 200 },
        { title: 'Game Changer', showtime: '05:00 PM', availableSeats: 60, price: 250 },
        { title: 'Identity', showtime: '08:30 PM', availableSeats: 45, price: 210 },
        { title: 'Housefull 5', showtime: '11:00 AM', availableSeats: 70, price: 180 },
    ];

    try {
        const count = await Movie.countDocuments();
        if (count === 0) {
            await Movie.insertMany(movieData);
            console.log('Initial movie data populated.');
        } else {
            console.log('Movies already exist in DB. Skipping initialization.');
        }
    } catch (error) {
        console.error('Error initializing movies:', error);
    }
};

// Connect to MongoDB Atlas
mongoose.connect(MONGODB_URI)
    .then(() => {
        console.log('MongoDB Connected!');
        initializeMovies(); 
    })
    .catch(err => console.log('MongoDB connection error:', err));


// --- 3. ROUTES ---

app.post('/api/register', async (req, res) => {
    try {
        const { username, password, email } = req.body;
        if (await User.findOne({ username })) {
            return res.status(400).json({ message: 'User already exists' });
        }
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);
        const user = new User({ username, password: hashedPassword, email });
        await user.save();
        res.status(201).json({ message: 'User registered successfully!' });
    } catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({ message: 'Server error during registration' });
    }
});

app.post('/api/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });
        if (!user) return res.status(400).json({ message: 'Invalid credentials' });
        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(400).json({ message: 'Invalid credentials' });
        res.json({ message: 'Login successful', username, email: user.email });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ message: 'Server error during login' });
    }
});

app.get('/api/movies', async (req, res) => {
    try {
        const movies = await Movie.find({}, '_id title showtime availableSeats price').sort({ title: 1 });
        res.json(movies);
    } catch (err) {
        console.error('Error fetching movies:', err);
        res.status(500).json({ message: 'Error fetching movies' });
    }
});

app.post('/api/book', async (req, res) => {
    const { username, movieId, seats } = req.body;
    const requestedSeats = parseInt(seats, 10);

    if (!username || requestedSeats <= 0 || isNaN(requestedSeats)) {
        return res.status(400).json({ message: 'Invalid booking data or seat count' });
    }

    try {
        const movie = await Movie.findOneAndUpdate(
            { _id: movieId, availableSeats: { $gte: requestedSeats } },
            { $inc: { availableSeats: -requestedSeats } },
            { new: true } 
        );

        if (!movie) {
            const existingMovie = await Movie.findById(movieId);
            if (!existingMovie) return res.status(404).json({ message: 'Movie not found' });
            return res.status(400).json({ message: `Insufficient seats. Only ${existingMovie.availableSeats} seats left.` });
        }

        const booking = new Booking({ username, movieId, seats: requestedSeats });
        await booking.save();

        res.json({
            message: 'Tickets booked successfully!',
            bookingId: booking._id,
            seatsBooked: requestedSeats,
            movieTitle: movie.title,
            moviePrice: movie.price
        });
    } catch (err) {
        console.error('Booking failed:', err);
        res.status(500).json({ message: 'Booking failed due to a server error.' });
    }
});


// --- 4. SERVER STARTUP ---
app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
});
