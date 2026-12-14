# Outfit Completer

## Project Overview

Outfit Completer is an interactive web application that helps users discover clothing items and create outfit combinations. Users can search for clothing products through the eBay API, receive outfit recommendations, save completed outfits and manage their personal clothing collection.

Visitors can use the Outfit Studio and eBay search without an account. Registration and login unlock a private clothing collection, saved outfits and AI styling based only on the signed-in user's wardrobe. MongoDB stores account data and server-side sessions.

## Technologies Used

- HTML5 – Website structure
- CSS3 – Styling and responsive layout
- JavaScript – Frontend functionality and API integration
- Node.js – Backend runtime
- Express.js – Server and API routes
- MongoDB Atlas – Cloud database
- eBay Browse API – Clothing product search
- GitHub – Version control

## Main Features

### 1. eBay Clothing Search
- Search for clothing products using keywords.
- Retrieve product listings through the eBay Browse API.
- Display product names, images and prices.
- Browse available product options using carousel navigation.

### 2. Outfit Recommendations
- Select a clothing item as the starting point.
- Generate recommendations for matching bottoms and shoes.
- Browse recommended products.
- Complete an outfit using selected clothing items.

### 3. Saved Outfits
- Save completed outfit combinations.
- Store outfit names, occasions, tops, bottoms and shoes in MongoDB.
- Display previously saved outfits.
- Refresh the saved outfits list.
- Retain saved outfits after refreshing the website.

### 4. Personal Wardrobe
- Add clothing items to a personal wardrobe.
- Enter clothing name, category, colour, brand and image URL.
- Display saved clothing items.
- Delete clothing items from the collection.
- Retrieve stored items from MongoDB after refreshing the website.

### 5. The Fit Lab
- Choose an occasion and style to generate three outfit recommendations.
- Recommendations use MongoDB clothing item IDs from the signed-in user's wardrobe.
- Each recommendation includes a top, bottom, shoes and a styling explanation.
- Save recommendations through the existing saved-outfits feature.

### 6. Accounts and private collections
- Create an account with an email and password, log in, and log out.
- Use the dedicated Account page for sign-in, registration and account settings.
- Open the account menu from the main navigation to reach My Collection, Account Settings or Log Out.
- Passwords are stored as salted scrypt hashes; raw passwords are never stored.
- Server-side sessions are stored in MongoDB and sent in HttpOnly, SameSite cookies.
- Each new clothing item and saved outfit is associated with its account.
- Existing clothing and outfit documents remain unchanged and unassigned; accounts cannot see or modify them.

## Database Structure

**Database:** `outfitCompleter`

The app's wardrobe and outfit data is stored in two MongoDB collections. Account records use `users`; server-side session records use `sessions`.

### clothingItems

Stores individual clothing items.

Fields:
- `_id`
- `userId` (new account-owned records only; existing records remain unassigned)
- `name`
- `category`
- `colour`
- `brand`
- `imageUrl`
- `createdAt`
- `updatedAt` (when updated)

### users

Stores normalized email addresses, password hashes and account creation dates. Passwords are never stored in plain text.

### sessions

Stores server-side login sessions and expires old sessions automatically. This collection is managed by the session store.

### outfits

Stores completed outfit combinations.

Fields:
- `_id`
- `userId` (new account-owned records only; existing records remain unassigned)
- `name`
- `occasion`
- `top`
- `bottom`
- `shoes`
- `createdAt`
- `updatedAt` (when updated)

## API Endpoints

### Clothing Items

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/clothing` | Retrieve the signed-in user's clothing items |
| POST | `/api/clothing` | Add a clothing item to the signed-in user's collection |
| PUT | `/api/clothing/:id` | Update an owned clothing item |
| DELETE | `/api/clothing/:id` | Delete an owned clothing item |

### Saved Outfits

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/outfits` | Retrieve the signed-in user's saved outfits |
| POST | `/api/outfits` | Save an outfit to the signed-in user's collection |
| PUT | `/api/outfits/:id` | Update an owned saved outfit |
| DELETE | `/api/outfits/:id` | Delete an owned saved outfit |

### Accounts

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/auth/csrf` | Start a session and receive its CSRF token |
| GET | `/api/auth/me` | Check the current login state |
| POST | `/api/auth/register` | Register and sign in |
| POST | `/api/auth/login` | Sign in |
| POST | `/api/auth/logout` | Destroy the current session |

### The Fit Lab

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/ai-outfits` | Generate three outfit recommendations from the signed-in user's wardrobe (login required) |

### eBay Search

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/search?q=keyword` | Search clothing products through eBay |

## Project Structure

```text
api-testing/
│
├── index.html
├── account.html
├── style.css
├── script.js
├── account.js
├── auth-client.js
├── server.js
├── package.json
├── package-lock.json
├── .env
└── README.md
```

## Installation and Setup

### 1. Install Dependencies

Open the project folder in Visual Studio Code and run:

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file in the project root.

The application requires the following environment variables:

```env
EBAY_CLIENT_ID=your_ebay_client_id
EBAY_CLIENT_SECRET=your_ebay_client_secret
MONGODB_URI=your_mongodb_connection_string
OPENAI_API_KEY=your_openai_api_key
SESSION_SECRET=generate_a_random_secret_at_least_32_characters_long
PORT=3000
```

Generate `SESSION_SECRET` locally, for example with `openssl rand -base64 48`. Replace the other placeholders with your own credentials. Never publish API credentials, database connection strings or the session secret. Keep `.env` out of version control.

### 3. Run the Application

Start the local server:

```bash
npm start
```

Open the application in your browser:

```text
http://localhost:3000
```

Select **Sign In** in the main navigation to open the Account page. Choose **Create Account** to register, or sign in with an existing account. After signing in, **My Account** opens the menu for My Collection, Account Settings and Log Out.

## Testing

Run the automated unit and authentication/ownership tests:

```bash
npm test
```

The authentication tests use an in-memory session store and fake collections; they do not connect to or change MongoDB data.

The following functionality was manually tested in the local application:

| Test | Result |
|---|---|
| eBay clothing search | Passed |
| Product results and images | Passed |
| Outfit recommendations | Passed |
| Complete Outfit functionality | Passed |
| Save outfits to MongoDB | Passed |
| Display saved outfits | Passed |
| Saved outfit persistence after refresh | Passed |
| Add clothing to Personal Wardrobe | Passed |
| Display wardrobe items | Passed |
| Wardrobe persistence after refresh | Passed |
| Delete wardrobe items | Passed |

**Testing note:** The above tests were performed manually in the local browser. Update this section if further testing identifies issues or additional functionality is verified.

## Future Improvements

- Allow users to edit clothing items and saved outfits through the interface.
- Add filtering and sorting options to the Personal Wardrobe.
- Improve outfit recommendations using additional clothing attributes.
- Add user accounts and individual wardrobes.
- Improve image uploading and clothing organization.

## Project Conclusion

Outfit Completer combines third-party API integration, dynamic frontend interactions and database storage to create an interactive outfit-completion experience. The application allows users to discover clothing products, build outfit combinations, save their outfits and manage their personal wardrobe.
