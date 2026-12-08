import React, { useState, useEffect } from 'react';
import DocumentViewer from './DocumentViewer';
import { getAuthHeaders } from '../utils/auth';

interface DocumentRegistrationProps {
  API_URL: string;
  onDocumentRegistered?: () => void;
}

const DocumentRegistration: React.FC<DocumentRegistrationProps> = ({ API_URL, onDocumentRegistered }) => {
  const accessClassifications = ['Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];
  const [newDocName, setNewDocName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [classId, setClassId] = useState<number | null>(null);
  const [fileNumberId, setFileNumberId] = useState<number | null>(null);
  const [folioNumberId, setFolioNumberId] = useState<number | null>(null);
  const [className, setClassName] = useState('');
  const [fileNumber, setFileNumber] = useState('');
  const [folioNumber, setFolioNumber] = useState('');
  const [securityClassification, setSecurityClassification] = useState('Level 3');
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [fileNumbers, setFileNumbers] = useState<{ id: number; file_number: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: string; text: string }>({ type: '', text: '' });
  const [viewingDocumentId, setViewingDocumentId] = useState<number | null>(null);

  useEffect(() => {
    fetchClasses();
  }, []);

  const fetchClasses = async () => {
    try {
      const response = await fetch(`${API_URL.replace('/documents', '/classification')}/classes`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setClasses(data);
      }
    } catch (error) {
      console.error('Failed to fetch classes:', error);
    }
  };

  const fetchFileNumbers = async (classId: number) => {
    try {
      const response = await fetch(`${API_URL.replace('/documents', '/classification')}/classes/${classId}/file-numbers`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setFileNumbers(data);
      }
    } catch (error) {
      console.error('Failed to fetch file numbers:', error);
    }
  };

  const fetchNextFolioNumber = async (fileNumberId: number) => {
    try {
      const response = await fetch(`${API_URL.replace('/documents', '/classification')}/file-numbers/${fileNumberId}/next-folio`, { headers: getAuthHeaders() });
      if (response.ok) {
        const data = await response.json();
        setFolioNumber(data.nextFolio);
      }
    } catch (error) {
      console.error('Failed to fetch next folio number:', error);
    }
  };

  const handleClassChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = parseInt(e.target.value) || null;
    const selectedClass = classes.find(c => c.id === id);
    setClassId(id);
    setClassName(selectedClass?.name || '');
    setFileNumberId(null);
    setFolioNumberId(null);
    setFileNumbers([]);
    setFileNumber('');
    setFolioNumber('');
    if (id) {
      fetchFileNumbers(id);
    }
  };

  const handleFileNumberChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = parseInt(e.target.value) || null;
    const selectedFn = fileNumbers.find(fn => fn.id === id);
    setFileNumberId(id);
    setFileNumber(selectedFn?.file_number || '');
    setFolioNumberId(null);
    setFolioNumber('');
    if (id) {
      fetchNextFolioNumber(id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newDocName.trim()) {
      setMessage({ type: 'error', text: 'Please enter a document name' });
      return;
    }

    if (!classId || !className.trim()) {
      setMessage({ type: 'error', text: 'Please select a class' });
      return;
    }

    if (!fileNumberId || !fileNumber.trim()) {
      setMessage({ type: 'error', text: 'Please select a file number' });
      return;
    }

    if (!folioNumber.trim()) {
      setMessage({ type: 'error', text: 'A folio number is required. Select a file number to generate it.' });
      return;
    }

    if (!accessClassifications.includes(securityClassification)) {
      setMessage({ type: 'error', text: 'Please select a valid security classification' });
      return;
    }

    if (!selectedFile) {
      setMessage({ type: 'error', text: 'Please select a file to upload' });
      return;
    }

    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      const formData = new FormData();
      formData.append('document', selectedFile);
      formData.append('documentMetadata', JSON.stringify({
        name: newDocName.trim(),
        class: className,
        securityClassification,
        fileNumber: fileNumber,
        folioNumber: folioNumber,
        classId: classId,
        fileNumberId: fileNumberId,
        folioNumberId: folioNumberId
      }));

      const headers = new Headers();
      const authHeaders = getAuthHeaders();
      if (authHeaders.Authorization) {
        headers.set('Authorization', authHeaders.Authorization);
      }

      const response = await fetch(`${API_URL}/upload`, {
        method: 'POST',
        body: formData,
        headers
      });

      let responseBody: any = null;
      const contentType = response.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        responseBody = await response.json();
      }

      if (!response.ok) {
        const errorMsg = responseBody?.error || responseBody?.message || `HTTP ${response.status}: Registration failed`;
        throw new Error(errorMsg);
      }

      setMessage({ type: 'success', text: 'Document registered successfully!' });
      setNewDocName('');
      setSelectedFile(null);
      setClassId(null);
      setFileNumberId(null);
      setFolioNumberId(null);
      setClassName('');
      setSecurityClassification('Level 3');
      setFileNumber('');
      setFolioNumber('');
      setFileNumbers([]);
      onDocumentRegistered?.();
    } catch (error: unknown) {
      let text: string;
      if (error instanceof Error) {
        text = error.message;
      } else if (typeof error === 'string') {
        text = error;
      } else {
        text = 'Registration failed - please check your connection and try again';
      }
      setMessage({ type: 'error', text });
      console.error('Document registration error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '2rem', padding: '1.5rem', backgroundColor: '#ffffff', borderRadius: '8px' }}>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '1rem' }}>
            <label htmlFor="documentName" style={{ display: 'block', marginBottom: '0.5rem' }}>
              Document Name
            </label>
            <input
              id="documentName"
              type="text"
              value={newDocName}
              onChange={(e) => setNewDocName(e.target.value)}
              placeholder="Enter document name"
              required
              style={{
                width: '100%',
                padding: '0.75rem',
                border: '1px solid #ddd',
                borderRadius: '4px'
              }}
              disabled={loading}
            />
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label htmlFor="fileUpload" style={{ display: 'block', marginBottom: '0.5rem' }}>
              Document File
            </label>
            <input
              id="fileUpload"
              type="file"
              required
              accept=".pdf,.doc,.docx,.xlsx,.xls,.xlsm,.jpg,.jpeg,.png,.txt"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setSelectedFile(e.target.files[0]);
                }
              }}
              disabled={loading}
              style={{
                width: '100%',
                padding: '0.75rem',
                border: '1px solid #ddd',
                borderRadius: '4px'
              }}
            />
            {selectedFile && (
              <div style={{ marginTop: '0.5rem', fontSize: '0.9rem', color: '#666' }}>
                Selected: {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
              </div>
            )}
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="classId" style={{ display: 'block', marginBottom: '0.5rem' }}>
                Class
              </label>
              <select
                id="classId"
                value={classId || ''}
                onChange={handleClassChange}
                required
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px'
                }}
                disabled={loading}
              >
                <option value="">-- Select Class --</option>
                {classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>{cls.name}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="fileNumberId" style={{ display: 'block', marginBottom: '0.5rem' }}>
                File Number
              </label>
              <select
                id="fileNumberId"
                value={fileNumberId || ''}
                onChange={handleFileNumberChange}
                required
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px'
                }}
                disabled={loading || !classId}
              >
                <option value="">-- Select File Number --</option>
                {fileNumbers.map((fn) => (
                  <option key={fn.id} value={fn.id}>{fn.file_number}</option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="securityClassification" style={{ display: 'block', marginBottom: '0.5rem' }}>
                Security classification
              </label>
              <select
                id="securityClassification"
                value={securityClassification}
                onChange={(e) => setSecurityClassification(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px'
                }}
                disabled={loading}
              >
                {accessClassifications.map(level => <option key={level} value={level}>{level}</option>)}
              </select>
              <small style={{ display: 'block', marginTop: '0.35rem', color: '#64748b' }}>
                New records default to Level 3.
              </small>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <label htmlFor="folioNumber" style={{ display: 'block', marginBottom: '0.5rem' }}>
                Folio Number (auto-generated)
              </label>
              <input
                id="folioNumber"
                type="text"
                value={folioNumber || ''}
                readOnly
                required
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  border: '1px solid #ddd',
                  borderRadius: '4px',
                  backgroundColor: '#f8f9fa',
                  color: '#333'
                }}
              />
            </div>

            <button
            type="submit"
            disabled={loading || !newDocName.trim() || !classId || !fileNumberId || !folioNumber.trim() || !accessClassifications.includes(securityClassification) || !selectedFile}
            style={{
              padding: '0.75rem 1.5rem',
              backgroundColor: loading ? '#ccc' : '#6f42c1',
              color: 'white',
              border: 'none',
              borderRadius: '4px',
              cursor: loading || !newDocName.trim() || !classId || !fileNumberId || !folioNumber.trim() || !accessClassifications.includes(securityClassification) || !selectedFile ? 'not-allowed' : 'pointer'
            }}
            >
              {loading ? 'Uploading...' : 'Register Document'}
            </button>
        </form>

        {message.text && (
          <div style={{
            padding: '1rem',
            borderRadius: '4px',
            marginTop: '1rem',
            backgroundColor: message.type === 'error' ? '#f8d7da' : '#d4edda',
            color: message.type === 'error' ? '#721c24' : '#155724'
          }}>
            {message.text}
          </div>
        )}
      </div>

      {viewingDocumentId && (
        <div style={{
          position: 'fixed',
          top: '0',
          left: '0',
          width: '100vw',
          height: '100vh',
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: '9999'
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '8px',
            width: '90vw',
            maxWidth: '900px',
            maxHeight: '85vh',
            overflow: 'auto',
            margin: '1rem'
          }}>
            <DocumentViewer
              documentId={viewingDocumentId}
              API_URL={API_URL}
              onClose={() => setViewingDocumentId(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default DocumentRegistration;
