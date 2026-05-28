import { useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);

    const prevTitle = document.title;
    document.title = "Página não encontrada (404) — TESA Agricultura de Precisão";

    const setMeta = (selector: string, attr: string, name: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      const prev = el.getAttribute("content");
      el.setAttribute("content", content);
      return () => {
        if (prev === null) el?.remove();
        else el?.setAttribute("content", prev);
      };
    };

    const restorers = [
      setMeta('meta[name="description"]', "name", "description", "A página que você procura não existe ou foi movida. Volte para o painel TESA de fertilidade e amostragem do solo."),
      setMeta('meta[property="og:title"]', "property", "og:title", "Página não encontrada — TESA"),
      setMeta('meta[property="og:description"]', "property", "og:description", "A página solicitada não foi encontrada no portal TESA Agricultura de Precisão."),
      setMeta('meta[name="robots"]', "name", "robots", "noindex, follow"),
    ];

    return () => {
      document.title = prevTitle;
      restorers.forEach(r => r());
    };
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">Oops! Page not found</p>
        <a href="/" className="text-primary underline hover:text-primary/90">
          Return to Home
        </a>
      </div>
    </div>
  );
};

export default NotFound;
