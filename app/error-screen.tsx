import styles from "./error-screen.module.css";

export default function ErrorScreen({ retry }: { retry?: () => void }) {
  const image = retry
    ? { src: "/asier/error.gif", still: "/asier/error.png", width: 480, height: 266 }
    : { src: "/asier/404.gif", still: "/asier/404.png", width: 426, height: 213 };

  return (
    <main className={styles.screen}>
      <div className={styles.alert}>
        <picture>
          <source media="(prefers-reduced-motion: reduce)" srcSet={image.still} />
          <img src={image.src} width={image.width} height={image.height} alt="" />
        </picture>
        <div role={retry ? "alert" : undefined}>
          <h1>{retry ? "Something went wrong" : "404 — Page Not Found"}</h1>
          <p>{retry ? "The page quit unexpectedly." : "I even checked the Trash."}</p>
        </div>
        <div className={styles.actions}>
          {retry && <button type="button" onClick={retry}>Try Again</button>}
          {/* Use a full navigation even if the app router failed. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/">
            <span className={styles.desktop}>Back to Desktop</span>
            <span className={styles.mobile}>{retry ? "Home" : "Back to Home Screen"}</span>
          </a>
        </div>
      </div>
    </main>
  );
}
