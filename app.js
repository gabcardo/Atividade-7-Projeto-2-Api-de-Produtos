const path = require("path");
const express = require("express");
const router = require("./router");

const app = express();
const PORTA = 3000;

app.use(express.static(path.join(__dirname, "public")));
app.use("/api", router);

// Rota inexistente
app.use((req, res) => {
    res.status(404).json({ erro: "Rota não encontrada" });
});

app.listen(PORTA, () => {
    console.log(`Servidor rodando em http://localhost:${PORTA}`);
});
