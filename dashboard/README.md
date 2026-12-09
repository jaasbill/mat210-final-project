# Dashboard engine

`engine.js` is a JavaScript port of the notebook's scoring engine and pre-match prediction (Sections 2–5). It powers the interactive dashboard's "future match" tab, reading the files the notebook writes in Section 9:

- `outputs/dashboard_model.json`: tour averages, shrinkage K, the rank-prior fit and σ
- `outputs/dashboard_players.csv`: each player's recency-weighted serve and return strengths and latest ranking

Usage in Node or a browser:

```js
const { predict } = require("./engine.js");          // or window.TennisEngine in a browser
const result = predict(playerA, playerB, model, 5);   // best of 5
console.log(result.winA);                             // player A's chance to win the match
```

The port was checked against the Python engine on 120 random matchups (best of 3 and best of 5, σ = 0 and σ = 0.03): the largest difference in win probability was about 1e-15, i.e. rounding error.
