"use client";

import ErrorScreen from "./error-screen";

export default function GlobalError() {
  return (
    <html lang="en">
      <head>
        <title>Something went wrong · Asier Bayon</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body>
        <ErrorScreen retry={() => window.location.reload()} />
      </body>
    </html>
  );
}
