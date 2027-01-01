import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import './Policies.css';

const PolicyLayout = ({
  badge,
  title,
  subtitle,
  lastUpdated,
  version,
  crossLinkLabel,
  crossLinkPath,
  children,
}) => {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const hasToken = Boolean(localStorage.getItem('token'));

  useEffect(() => {
    window.scrollTo(0, 0);
    document.body.classList.remove('dark-mode', 'light-mode');
    document.body.removeAttribute('data-theme');
    document.body.style.backgroundColor = '#ffffff';
    document.body.style.color = '#111111';
  }, [pathname]);

  const handleBack = () => {
    if (localStorage.getItem('token')) {
      navigate('/new_page');
    } else {
      navigate('/');
    }
  };

  return (
    <div className="policy-page-container">
      <header className="policy-header">
        <div
          className="policy-logo"
          onClick={handleBack}
          role="button"
          tabIndex={0}
          title="Engram"
        >
          Engram
        </div>
        <button
          className="policy-back-btn"
          onClick={handleBack}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          {hasToken ? 'Back to Workspace' : 'Back to Home'}
        </button>
      </header>

      <main className="policy-main">
        <div className="policy-hero">
          <span className="policy-badge">{badge}</span>
          <h1 className="policy-title">{title}</h1>
          <p className="policy-subtitle">{subtitle}</p>
          <div className="policy-meta">
            <span>Last Updated: {lastUpdated}</span>
            <span>Version: {version}</span>
          </div>
        </div>

        <div className="policy-content">{children}</div>
      </main>

      <footer className="policy-footer">
        <div className="policy-footer-container">
          <p className="policy-footer-copy">
            © {new Date().getFullYear()} Engram Technologies. All rights reserved.
          </p>
          <div className="policy-footer-links">
            <button
              className="policy-footer-btn"
              onClick={() => navigate(crossLinkPath)}
            >
              {crossLinkLabel}
            </button>
            <button
              className="policy-footer-btn"
              onClick={handleBack}
            >
              Back to {hasToken ? 'Workspace' : 'Home'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default PolicyLayout;
