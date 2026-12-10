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
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-[#4F46E5]">
                Verified UMS Faculty Account · {user?.designation || 'Faculty Member'}
              </p>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1E293B]">
                {user?.fullName}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-[#1E293B]/65">
                Teacher ID: {user?.universityId}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              UMS Verified
            </span>
          </div>

          <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-[#1E293B]/10 pt-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="flex items-start gap-2">
              <Building2 className="mt-0.5 h-4 w-4 text-[#4F46E5]" />
              <div>
                <dt className="text-[#1E293B]/55">Faculty</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">
                  {user?.facultyName || '—'}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <GraduationCap className="mt-0.5 h-4 w-4 text-[#4F46E5]" />
              <div>
                <dt className="text-[#1E293B]/55">Department</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">
                  {user?.departmentName || '—'}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Mail className="mt-0.5 h-4 w-4 text-[#4F46E5]" />
              <div>
                <dt className="text-[#1E293B]/55">Email</dt>
                <dd className="mt-0.5 font-medium text-[#1E293B]">{user?.email}</dd>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Phone className="mt-0.5 h-4 w-4 text-[#4F46E5]" />
              <div>
                <dt className="text-[#1E293B]/55">Phone</dt>
                <dd className="mt-0.5 font-mono font-medium tabular-nums text-[#1E293B]">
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
      <div className="flex flex-col gap-4 rounded-[12px] border border-[#1E293B]/10 bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-xs font-semibold text-[#4F46E5]">
            Teacher Workspace · {user?.departmentName || 'Pundra University'}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-[#1E293B]">
            Welcome, {user?.fullName}
          </h2>
          <p className="mt-1 text-xs text-[#1E293B]/65">
            Upload course materials to e-Library, archive supervised theses in Digital Library, and generate Batch Wise Student Reports from UMS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('e-library')}
            className="inline-flex items-center gap-1.5 rounded-[10px] bg-[#4F46E5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4338CA] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload to e-Library</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('digital-library')}
            className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#1E293B]/15 bg-white px-4 py-2 text-xs font-semibold text-[#1E293B] hover:bg-[#F8FAFC] whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5 text-[#4F46E5]" />
            <span>Upload Thesis / Research</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <p className="text-xs text-[#1E293B]/60">e-Library Catalog</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-[#4F46E5]">{eLibCount}</p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55">e-Books, notes &amp; journals</p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <p className="text-xs text-[#1E293B]/60">Digital Library Archive</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-sky-700">{digitalCount}</p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55">Theses &amp; research papers</p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <p className="text-xs text-[#1E293B]/60">My Uploaded Documents</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-emerald-700">
            {myUploads.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#1E293B]/55">Published by your account</p>
        </div>
        <div className="rounded-[12px] border border-[#1E293B]/10 bg-white p-5">
          <p className="text-xs text-[#1E293B]/60">UMS Account Status</p>
          <p className="mt-2 text-2xl font-bold text-emerald-600">Verified</p>
          <p className="mt-0.5 font-mono text-[11px] text-[#1E293B]/55">{user?.universityId}</p>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('academic-search')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/40"
        >
          <Search className="h-5 w-5 text-[#4F46E5]" />
          <p className="text-sm font-semibold text-[#1E293B]">Search Theses &amp; Topics</p>
          <p className="text-xs text-[#1E293B]/60">
            Filter university research by thesis title, keywords, Faculty, Department, Program, and Batch.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('student-report')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/40"
        >
          <ClipboardList className="h-5 w-5 text-[#4F46E5]" />
          <p className="text-sm font-semibold text-[#1E293B]">Batch Wise Student Report</p>
          <p className="text-xs text-[#1E293B]/60">
            Query UMS student records by Faculty, Department, Program, Batch, Section, and Status.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('e-library')}
          className="flex flex-col items-start gap-2 rounded-[12px] border border-[#1E293B]/10 bg-white p-5 text-left transition-colors hover:border-[#4F46E5]/40"
        >
          <BookOpen className="h-5 w-5 text-[#4F46E5]" />
          <p className="text-sm font-semibold text-[#1E293B]">Manage Course Materials</p>
          <p className="text-xs text-[#1E293B]/60">
            Share lecture notes, e-books, and lab manuals directly with verified students.
          </p>
        </button>
      </div>
    </div>
  );
}
