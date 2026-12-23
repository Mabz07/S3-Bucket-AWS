import { useState, useEffect } from 'react';
import './App.css';

// Change localhost to your EC2 public IP when deploying
const API_BASE = 'http://localhost:5000/api';

function App() {
  const [username, setUsername] = useState('');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');

  const [folders, setFolders] = useState({});
  const [expiryValue, setExpiryValue] = useState(60);
  const [expiryUnit, setExpiryUnit] = useState('seconds');
  const [generatedUrls, setGeneratedUrls] = useState({});

  const fetchFiles = async () => {
    try {
      const res = await fetch(`${API_BASE}/files`);
      const data = await res.json();
      setFolders(data.folders || {});
    } catch (err) {
      console.error('Error fetching files:', err);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!username.trim() || selectedFiles.length === 0) {
      setMessage('Please enter a username and select at least one file.');
      return;
    }

    setUploading(true);
    setMessage('');

    const formData = new FormData();
    formData.append('username', username);
    for (let i = 0; i < selectedFiles.length; i++) {
      formData.append('files', selectedFiles[i]);
    }

    try {
      const res = await fetch(`${API_BASE}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(data.message);
        setSelectedFiles([]);
        e.target.reset();
        fetchFiles();
      } else {
        setMessage(data.error || 'Upload failed.');
      }
    } catch (err) {
      setMessage('Network error while uploading.');
    } finally {
      setUploading(false);
    }
  };

  const getPresignedUrl = async (key) => {
    let multiplier = 1;
    if (expiryUnit === 'minutes') multiplier = 60;
    if (expiryUnit === 'hours') multiplier = 3600;
    const expiresIn = Math.max(1, Number(expiryValue) * multiplier);

    try {
      const res = await fetch(`${API_BASE}/presigned-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, expiresIn }),
      });
      const data = await res.json();
      if (res.ok) {
        setGeneratedUrls((prev) => ({
          ...prev,
          [key]: { url: data.url, expiresIn: data.expiresIn },
        }));
      }
    } catch (err) {
      console.error('Error generating URL:', err);
    }
  };

  return (
    <div className="container">
      <h1>AWS S3 File Manager</h1>

      <section className="card">
        <h2>Upload Files</h2>
        <form onSubmit={handleUpload} className="upload-form">
          <input
            type="text"
            placeholder="Enter username (e.g. maha)"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
          <input
            type="file"
            multiple
            onChange={(e) => setSelectedFiles(e.target.files)}
            required
          />
          <button type="submit" disabled={uploading}>
            {uploading ? 'Uploading...' : 'Upload to S3'}
          </button>
        </form>
        {message && <p className="status-msg">{message}</p>}
      </section>

      <section className="card">
        <div className="dashboard-header">
          <h2>Bucket Files</h2>
          <div className="expiry-controls">
            <label>URL Expiry: </label>
            <input
              type="number"
              min="1"
              value={expiryValue}
              onChange={(e) => setExpiryValue(e.target.value)}
            />
            <select
              value={expiryUnit}
              onChange={(e) => setExpiryUnit(e.target.value)}
            >
              <option value="seconds">Seconds</option>
              <option value="minutes">Minutes</option>
              <option value="hours">Hours</option>
            </select>
            <button onClick={fetchFiles} className="secondary-btn">
              Refresh
            </button>
          </div>
        </div>

        {Object.keys(folders).length === 0 ? (
          <p className="empty">No files found in bucket.</p>
        ) : (
          Object.entries(folders).map(([folderName, files]) => (
            <div key={folderName} className="folder-group">
              <h3>Folder: {folderName}</h3>
              <ul>
                {files.map((file) => (
                  <li key={file.key} className="file-item">
                    <div className="file-info">
                      <strong>{file.name}</strong>
                      <span>({(file.size / 1024).toFixed(2)} KB)</span>
                    </div>
                    <button onClick={() => getPresignedUrl(file.key)}>
                      Get URL
                    </button>
                    {generatedUrls[file.key] && (
                      <div className="url-box">
                        <a
                          href={generatedUrls[file.key].url}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open / Download (expires in {generatedUrls[file.key].expiresIn}s)
                        </a>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  );
}

export default App;