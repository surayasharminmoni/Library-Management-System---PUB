import { useEffect, useState } from 'react';
import {
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Mail,
  Phone,
  Search,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import type { DigitalResourceItem, TeacherNavPage } from '../types/library';

interface TeacherPortalPageProps {
  mode: 'dashboard' | 'profile';
  onNavigate: (page: TeacherNavPage) => void;
}

export function TeacherPortalPage({ mode, onNavigate }: TeacherPortalPageProps) {
  const { user, apiFetch } = useAuth();
  const [resources, setResources] = useState<DigitalResourceItem[]>([]);

  useEffect(() => {
    void apiFetch<{ items: DigitalResourceItem[] }>('/api/resources')
      .then((res) => setResources(res.items))
      .catch(() => setResources([]));
  }, [apiFetch]);

  const eLibCount = resources.filter((r) => r.library_type === 'e-library').length;
  const digitalCount = resources.filter((r) => r.library_type === 'digital-library').length;
  const myUploads = resources.filter((r) => r.uploaded_by === user?.id);

  if (mode === 'profile') {
    return (
      <div className="space-y-6">
        <div className="rounded-[12px] border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-[#1D4ED8]">
                Verified UMS Faculty Account · {user?.designation || 'Faculty Member'}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
                {user?.fullName}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                Teacher ID: {user?.universityId}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              UMS Verified
            </span>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-slate-200 pt-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-4 w-4 text-[#1D4ED8]" />
              <div>
                <dt className="text-slate-500">Faculty</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {user?.facultyName || '—'}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <GraduationCap className="mt-0.5 h-4 w-4 text-[#1D4ED8]" />
              <div>
                <dt className="text-slate-500">Department</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">
                  {user?.departmentName || '—'}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Mail className="mt-0.5 h-4 w-4 text-[#1D4ED8]" />
              <div>
                <dt className="text-slate-500">Email</dt>
                <dd className="mt-0.5 font-semibold text-slate-900">{user?.email}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Phone className="mt-0.5 h-4 w-4 text-[#1D4ED8]" />
              <div>
                <dt className="text-slate-500">Phone</dt>
                <dd className="mt-0.5 font-mono font-semibold tabular-nums text-slate-900">
                  {user?.phone || '—'}
                </dd>
              </div>
            </div>
          </dl>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="flex flex-col gap-4 rounded-[12px] border border-slate-200 bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#1D4ED8]">
            Teacher Workspace · {user?.departmentName || 'Pundra University'}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-900">
            Welcome, {user?.fullName}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Upload course materials to e-Library, archive supervised theses in Digital Library, and generate Batch Wise Student Reports from UMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('e-library')}
            className="inline-flex items-center gap-1.5 rounded-[9px] bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload to e-Library</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('digital-library')}
            className="inline-flex items-center gap-1.5 rounded-[9px] border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>Upload Thesis / Research</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">e-Library Catalog</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#1D4ED8]">{eLibCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">e-Books, notes &amp; journals</p>
        </div>
        <div className="rounded-[12px] border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Digital Library Archive</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">{digitalCount}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Theses &amp; research papers</p>
        </div>
        <div className="rounded-[12px] border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">My Uploaded Documents</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {myUploads.length}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Published by your account</p>
        </div>
        <div className="rounded-[12px] border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">UMS Account Status</p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">Verified</p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500">{user?.universityId}</p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('academic-search')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#1D4ED8]/50 hover:bg-slate-50/50"
        >
          <Search className="h-5 w-5 text-[#1D4ED8]" />
          <p className="text-sm font-semibold text-slate-900">Search Theses &amp; Topics</p>
          <p className="text-xs text-slate-600">
            Filter university research by thesis title, keywords, Faculty, Department, Program, and Batch.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('student-report')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#1D4ED8]/50 hover:bg-slate-50/50"
        >
          <ClipboardList className="h-5 w-5 text-[#1D4ED8]" />
          <p className="text-sm font-semibold text-slate-900">Batch Wise Student Report</p>
          <p className="text-xs text-slate-600">
            Query UMS student records by Faculty, Department, Program, Batch, Section, and Status.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('e-library')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#1D4ED8]/50 hover:bg-slate-50/50"
        >
          <BookOpen className="h-5 w-5 text-[#1D4ED8]" />
          <p className="text-sm font-semibold text-slate-900">Manage Course Materials</p>
          <p className="text-xs text-slate-600">
            Share lecture notes, e-books, and lab manuals directly with verified students.
          </p>
        </button>
      </div>
    </div>
  );
}
