import { useEffect, useState } from 'react';
import { Upload, Download, Trash2, FileText } from 'lucide-react';
import api, { getApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { EmptyState, Modal, PageHeader, SkeletonRows } from '../components/UI';
import { formatBytes, formatDate } from '../utils/format';

export default function DocumentsPage() {
  const { showToast } = useToast();
  const [docs, setDocs] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [studentId, setStudentId] = useState('');
  const [docType, setDocType] = useState('id_proof');
  const [file, setFile] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const [dRes, sRes] = await Promise.all([api.get('/documents'), api.get('/students', { params: { limit: 100 } })]);
      setDocs(dRes.data.data || []);
      setStudents(sRes.data.data || []);
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file || !studentId) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('student_id', studentId);
      fd.append('doc_type', docType);
      fd.append('file', file);
      await api.post('/documents', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      showToast('Document uploaded securely');
      setModalOpen(false);
      setFile(null);
      setStudentId('');
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc) {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_name;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      showToast(getApiError(err, 'Download failed'), 'error');
    }
  }

  async function handleDelete(doc) {
    try {
      await api.delete(`/documents/${doc.id}`);
      showToast('Document removed');
      load();
    } catch (err) {
      showToast(getApiError(err), 'error');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documents"
        subtitle="Protected student documents (JPG, PNG, WEBP, PDF). Downloads require authentication."
        actions={
          <button type="button" onClick={() => setModalOpen(true)} className="btn-primary">
            <Upload className="w-4 h-4" /> Upload Document
          </button>
        }
      />

      <div className="crm-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/80 border-b border-slate-200">
              <tr>
                <th className="th-cell">File Name</th>
                <th className="th-cell">Student</th>
                <th className="th-cell">Type</th>
                <th className="th-cell">Size</th>
                <th className="th-cell">Uploaded</th>
                <th className="th-cell text-right">Actions</th>
              </tr>
            </thead>
            {loading ? (
              <SkeletonRows rows={5} cols={6} />
            ) : docs.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={6}><EmptyState title="No documents uploaded" description="Attach student photos, ID proofs and certificates securely." /></td>
                </tr>
              </tbody>
            ) : (
              <tbody className="divide-y divide-slate-100">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="td-cell">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-accent shrink-0" />
                        <span className="font-medium text-slate-900 truncate max-w-xs">{d.original_name}</span>
                      </div>
                    </td>
                    <td className="td-cell text-xs">{d.student_name} ({d.student_code})</td>
                    <td className="td-cell text-xs capitalize">{d.doc_type.replace('_', ' ')}</td>
                    <td className="td-cell text-xs text-slate-500">{formatBytes(d.file_size)}</td>
                    <td className="td-cell text-xs text-slate-500">{formatDate(d.created_at)}</td>
                    <td className="td-cell text-right whitespace-nowrap">
                      <button type="button" onClick={() => handleDownload(d)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-accent" title="Download">
                        <Download className="w-4 h-4" />
                      </button>
                      <button type="button" onClick={() => handleDelete(d)} className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600" title="Delete">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Student Document">
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="crm-label">Student *</label>
            <select required value={studentId} onChange={(e) => setStudentId(e.target.value)} className="crm-input">
              <option value="">Select student...</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.full_name} ({s.student_code})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="crm-label">Document Type</label>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="crm-input">
              <option value="photo">Student Photograph</option>
              <option value="id_proof">ID Proof</option>
              <option value="certificate">Educational Certificate</option>
              <option value="other">Other Document</option>
            </select>
          </div>
          <div>
            <label className="crm-label">File (JPG, PNG, WEBP, PDF) *</label>
            <input type="file" required accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} className="crm-input" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={uploading} className="btn-primary">{uploading ? 'Uploading...' : 'Upload'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
