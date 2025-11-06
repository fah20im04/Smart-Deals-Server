const express = require('express');
const cors = require('cors');
require('dotenv').config();
const jwt = require('jsonwebtoken');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
var admin = require("firebase-admin");


const app = express();
const port = process.env.PORT || 3000;


var serviceAccount = require("./smart-adminfirebase-adminsdk.json");

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});


// Middleware
app.use(cors());
app.use(express.json());

const verifyFirebaseToken = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).send({ message: 'Unauthorized access' });

    const token = authHeader.split(' ')[1];
    if (!token) return res.status(401).send({ message: 'Unauthorized access' });

    try {
        const decoded = await admin.auth().verifyIdToken(token);
        console.log('✅ Firebase token verified:', decoded); // <-- should log here
        req.token_email = decoded.email;
        next();
    } catch (error) {
        console.error('❌ Firebase token verification failed:', error.code, error.message);
        return res.status(401).send({ message: 'Unauthorized access' });
    }
};




// const logger = (req, res, next) => {
//     console.log('logging info');
//     next();
// }

// const verifyFBtoken = async (req, res, next) => {

//     console.log('in the verify middleware', req.headers.authorization);
//     if (!req.headers.authorization) {
//         // do not alllowed to go
//         return res.status(401).send({ message: 'unauthorized access' });
//     }
//     const token = req.headers.authorization.split(' ')[1];
//     if (!token) {
//         return res.status(401).send({ message: 'unauthoeized access' });
//     }

//     // verify token

//     try {
//         const userInfo = await admin.auth().verifyIdToken(token);
//         req.token_email = userInfo.email;
//         console.log('after token validation', userInfo);

//         next();
//     }
//     catch {
//         console.log('invalid token');
//         return res.status(401).send({ message: 'unauthoeized access' });
//     }



// }

// MongoDB URI
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.qvklz1c.mongodb.net/unSmart_DB?retryWrites=true&w=majority`;


const verifyJWTToken = (req, res, next) => {

    const authorization = req.headers.authorization;
    if (!authorization) {
        return res.status(401).send({ message: 'unathorize access' })
    }
    const token = authorization.split(' ')[1];
    if (!token) {
        return res.status(401).send({ message: 'unathorize access' })
    }
    jwt.verify(token, process.env.JWT_SECRET, (err, decoded) => {
        if (err) {
            return res.status(401).send({ message: 'unauthorized access' });

        }
        //put it in the right place 
        console.log(decoded)
        req.token_email = decoded.email;
        next();
    })



}


const client = new MongoClient(uri, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true
    }
});

async function run() {
    try {
        await client.connect();
        console.log("✅ Connected to MongoDB!");

        const db = client.db("unSmart_DB");
        const productsCollection = db.collection("products");

        const bidsCollection = db.collection('Bids');

        const usersCollection = db.collection('users');

        // jwt related api
        app.post('/getToken', (req, res) => {
            const loggedUser = req.body;
            const token = jwt.sign(loggedUser, process.env.JWT_SECRET, { expiresIn: '1h' })
            res.send({ token: token })
        })

        // users API

        app.post('/users', async (req, res) => {
            const newUser = req.body;
            const email = newUser.email; // ✅ extract email properly

            const query = { email: email };
            const existingUser = await usersCollection.findOne(query);

            if (existingUser) {
                res.send({ message: 'User already exists. Do not insert again.' });
            } else {
                const result = await usersCollection.insertOne(newUser);
                res.send(result);
            }
        });

        // products API
        app.get('/products', async (req, res) => {
            // const projectFields = { title: 1, price_min: 1, price_max: 1,image:1 }
            // const cursor = productsCollection.find().sort({ price_min: -1 }).limit(6).project(projectFields);

            console.log(req.query)
            const email = req.query.email;
            const query = {}
            if (email) {
                query.email = email;
            }



            const cursor = productsCollection.find(query);
            const result = await cursor.toArray();
            res.send(result);
        });

        app.get('/latest-products', async (req, res) => {
            const cursor = productsCollection.find().sort({ created_at: -1 }).limit(6);
            const result = await cursor.toArray();
            res.send(result);
        })

        app.get('/products/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const product = await productsCollection.findOne({ _id: id }); // treat as string

                if (!product) {
                    return res.status(404).json({ message: "Product not found" });
                }

                res.json(product);
            } catch (err) {
                console.error(err);
                res.status(500).json({ message: "Server error", error: err.message });
            }
        });






        app.post('/products', async (req, res) => {
            console.log('headers in the post', req.headers)
            const newProduct = req.body;
            if (newProduct._id) newProduct._id = new ObjectId(newProduct._id);
            const result = await productsCollection.insertOne(newProduct);
            res.send(result);
        });

        app.patch('/products/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) };
            const updatedProduct = req.body;
            const update = {
                $set: {
                    name: updatedProduct.name,
                    price: updatedProduct.price
                }
            }
            const result = await productsCollection.updateOne(query, update);
            res.send(result);

        })

        app.delete('/products/:id', async (req, res) => {
            const id = req.params.id;
            const query = { _id: new ObjectId(id) };
            const result = await productsCollection.deleteOne(query);
            res.send(result);

        })
        // bids related apis with firebase token verify

        // app.get('/bids', logger, verifyFBtoken, async (req, res) => {
        //     try {
        //         const email = req.query.email;
        //         const query = {};

        //         if (email) {
        //             if (email !== req.token_email) {   // ✅ fixed variable name
        //                 return res.status(403).send({ message: "forbidden access" });
        //             }
        //             query.buyer_email = email;
        //         }

        //         const bids = await bidsCollection.find(query).toArray();
        //         res.send(bids);
        //     } catch (err) {
        //         console.error("❌ Error in /bids:", err);
        //         res.status(500).send({ error: "Server error", details: err.message });
        //     }
        // });

        app.get('/bids', verifyFirebaseToken, async (req, res) => {
            const email = req.query.email;
            const query = {}
            if (email) {
                query.buyer_email = email;
                if(email !== req.token_email){
                    return res.status(403).send({message: 'forbiden access'})
                }
            }

            // verify user have acccess to see data

            if (email !== req.token_email) {
                return res.status(403).send({ message: 'Forbidden Access' })
            }

            const cursor = bidsCollection.find(query)
            const result = await cursor.toArray()
            res.send(result);
        })


        app.get('/products/bids/:productId', verifyFirebaseToken, async (req, res) => {
            try {
                const productId = req.params.productId;

                // Convert to ObjectId for MongoDB
                const query = { product: new ObjectId(productId) };
                const bids = await bidsCollection.find(query).sort({ bid_price: -1 }).toArray();

                res.send(bids);
            } catch (err) {
                console.error('❌ Error fetching bids:', err);
                res.status(500).send({ error: 'Failed to fetch bids', details: err.message });
            }
        });


        // app.get('/bids', async (req, res) => {

        //     const query = {};
        //     if (query.email) {
        //         query.buyer_email = email;
        //     }


        //     const cursor = bidsCollection.find(query);
        //     const result = await cursor.toArray();
        //     res.send(result);
        // })


        app.post('/bids', async (req, res) => {
            try {
                const bid = req.body;

                // Convert _id and product to ObjectId if needed
                if (bid._id) bid._id = new ObjectId(bid._id);
                if (bid.product) bid.product = new ObjectId(bid.product);

                const result = await bidsCollection.insertOne(bid);
                res.send(result);
            } catch (err) {
                console.error(err);
                res.status(500).send({ error: "Server error", details: err.message });
            }
        });
        // app.delete('/bids/:id',async(req,res)=>{
        //     const id = req.params.id;
        //     const query = {_id: new ObjectId(id)}
        //     const result = await bidsCollection.deleteOne(query);
        //     res.send(result);
        // })

        app.delete('/bids/:id', async (req, res) => {
            try {
                const id = req.params.id;
                const query = { _id: new ObjectId(id) };
                const result = await bidsCollection.deleteOne(query);

                if (result.deletedCount === 0) {
                    return res.status(404).send({ error: "Bid not found" });
                }

                res.send({ message: "Bid deleted successfully", result });
            } catch (err) {
                console.error("❌ Delete error:", err);
                res.status(500).send({ error: "Server error", details: err.message });
            }
        });


        // app.delete('/bids/:id', async (req, res) => {
        //     const id = req.params.id;
        //     const query = { _id: new ObjectId(id) };
        //     const result = await bidsCollection.deleteOne(query);
        //     res.send(query);
        // })



        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment, you successfully connected to MongoDB!")

    } catch (err) {
        console.error(err);
    }
}

run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('Smart server is running ');
});

app.listen(port, () => {
    console.log(`Server running on port: ${port}`);
});
