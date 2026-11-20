import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit2,
  FolderTree,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useRetail } from '../../context/RetailContext';

export const DepartmentsManager: React.FC = () => {
  const {
    departments,
    products,
    addDepartment,
    updateDepartment,
    deleteDepartment,
    addSubDepartment,
    updateSubDepartment,
    deleteSubDepartment,
  } = useRetail();

  const [newDeptName, setNewDeptName] = useState('');
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [editingDeptName, setEditingDeptName] = useState('');

  const [addingSubForDeptId, setAddingSubForDeptId] = useState<string | null>(null);
  const [newSubName, setNewSubName] = useState('');

  const [editingSub, setEditingSub] = useState<{
    deptId: string;
    subId: string;
    name: string;
  } | null>(null);

  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const productCounts = useMemo(() => {
    const deptCounts = new Map<string, number>();
    const subCounts = new Map<string, number>();

    departments.forEach((d) => {
      const dLower = d.name.trim().toLowerCase();
      const dProds = products.filter(
        (p) =>
          p.departmentId === d.id ||
          (p.category || '').trim().toLowerCase() === dLower
      );
      deptCounts.set(d.id, dProds.length);

      d.subDepartments.forEach((s) => {
        const sLower = s.name.trim().toLowerCase();
        const sCount = dProds.filter(
          (p) =>
            p.subDepartmentId === s.id ||
            (p.subCategory || '').trim().toLowerCase() === sLower
        ).length;
        subCounts.set(`${d.id}:${s.id}`, sCount);
      });
    });

    return { deptCounts, subCounts };
  }, [departments, products]);

  const handleCreateDept = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addDepartment(newDeptName);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Could not create department.' });
      return;
    }
    setNewDeptName('');
    setFeedback({ ok: true, text: `Department "${res.department?.name}" created.` });
  };

  const handleSaveDeptEdit = (deptId: string) => {
    const res = updateDepartment(deptId, editingDeptName);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Could not update department.' });
      return;
    }
    setEditingDeptId(null);
    setEditingDeptName('');
    setFeedback({ ok: true, text: 'Department renamed.' });
  };

  const handleDeleteDept = (deptId: string) => {
    const res = deleteDepartment(deptId);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Cannot delete department.' });
      return;
    }
    if (editingDeptId === deptId) setEditingDeptId(null);
    if (addingSubForDeptId === deptId) setAddingSubForDeptId(null);
    setFeedback({ ok: true, text: 'Department deleted.' });
  };

  const handleCreateSub = (e: React.FormEvent, deptId: string) => {
    e.preventDefault();
    const res = addSubDepartment(deptId, newSubName);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Could not add sub-department.' });
      return;
    }
    setNewSubName('');
    setAddingSubForDeptId(null);
    setFeedback({ ok: true, text: 'Sub-Department added.' });
  };

  const handleSaveSubEdit = () => {
    if (!editingSub) return;
    const res = updateSubDepartment(
      editingSub.deptId,
      editingSub.subId,
      editingSub.name
    );
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Could not update sub-department.' });
      return;
    }
    setEditingSub(null);
    setFeedback({ ok: true, text: 'Sub-Department renamed.' });
  };

  const handleDeleteSub = (deptId: string, subId: string) => {
    const res = deleteSubDepartment(deptId, subId);
    if (!res.ok) {
      setFeedback({ ok: false, text: res.error || 'Cannot delete sub-department.' });
      return;
    }
    if (editingSub && editingSub.subId === subId) setEditingSub(null);
    setFeedback({ ok: true, text: 'Sub-Department deleted.' });
  };

  return (
    <div className="space-y-3 text-[13px]">
      {/* Create Department Form */}
      <form
        onSubmit={handleCreateDept}
        className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3.5 space-y-2.5"
      >
        <div className="flex items-center gap-2">
          <FolderTree className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <h2 className="text-[14px] font-bold text-white">Departments &amp; Sub-Departments</h2>
            <p className="text-[11px] text-neutral-400">
              Create Departments (e.g. Groceries, Beverages) and Sub-Departments inside them
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newDeptName}
            onChange={(e) => setNewDeptName(e.target.value)}
            placeholder="New Department Name (e.g. Groceries, Hardware)"
            className="flex-1 min-h-[40px] bg-neutral-950 border border-neutral-700 rounded-xl px-3 text-white focus:border-emerald-500 focus:outline-hidden"
          />
          <button
            type="submit"
            className="min-h-[40px] px-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create</span>
          </button>
        </div>
      </form>

      {feedback && (
        <div
          className={`rounded-xl px-3 py-2 text-[12px] flex items-center justify-between gap-2 border ${
            feedback.ok
              ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200'
              : 'bg-rose-950/70 border-rose-700 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="font-bold cursor-pointer shrink-0"
          >
            OK
          </button>
        </div>
      )}

      {/* Department Cards */}
      {departments.length === 0 ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 text-center text-[12px] text-neutral-400">
          No departments created yet. Add one above (e.g. Groceries, Hardware, Beverages).
        </div>
      ) : (
        <div className="space-y-2.5">
          {departments.map((dept) => {
            const prodCount = productCounts.deptCounts.get(dept.id) ?? 0;
            const isEditing = editingDeptId === dept.id;
            const isAddingSub = addingSubForDeptId === dept.id;

            return (
              <div
                key={dept.id}
                className="bg-neutral-900 border border-neutral-800 rounded-2xl p-3 space-y-2.5"
              >
                {/* Department Header Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isEditing ? (
                    <div className="flex-1 flex items-center gap-1.5 min-w-[200px]">
                      <input
                        type="text"
                        autoFocus
                        value={editingDeptName}
                        onChange={(e) => setEditingDeptName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveDeptEdit(dept.id);
                          }
                        }}
                        className="flex-1 min-h-[36px] bg-neutral-950 border border-emerald-600 rounded-lg px-2.5 text-white text-[13px] font-bold focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveDeptEdit(dept.id)}
                        className="min-h-[36px] px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold text-[12px] flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingDeptId(null)}
                        className="min-h-[36px] px-2 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDeptId(dept.id);
                        setEditingDeptName(dept.name);
                      }}
                      className="text-left group cursor-pointer min-w-0"
                      title="Click to edit Department name"
                    >
                      <div className="text-[14px] font-bold text-white group-hover:text-emerald-400 flex items-center gap-1.5">
                        <span className="truncate">{dept.name}</span>
                        <span className="text-[11px] font-mono font-normal text-neutral-400">
                          ({prodCount} {prodCount === 1 ? 'product' : 'products'})
                        </span>
                      </div>
                    </button>
                  )}

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setAddingSubForDeptId(isAddingSub ? null : dept.id);
                        setNewSubName('');
                      }}
                      className="h-8 px-2.5 bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/80 text-emerald-300 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Sub-Department</span>
                    </button>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDeptId(dept.id);
                          setEditingDeptName(dept.name);
                        }}
                        className="h-8 w-8 bg-neutral-800 hover:bg-neutral-700 text-neutral-300 rounded-lg flex items-center justify-center cursor-pointer"
                        title="Edit Department"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDeleteDept(dept.id)}
                      className={`h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer ${
                        prodCount > 0
                          ? 'bg-neutral-800/70 text-neutral-500 hover:text-amber-400'
                          : 'bg-neutral-800 hover:bg-rose-950/70 text-neutral-400 hover:text-rose-400'
                      }`}
                      title={
                        prodCount > 0
                          ? `Blocked: ${prodCount} product(s) assigned`
                          : 'Delete Department'
                      }
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Add Sub-Department Form */}
                {isAddingSub && (
                  <form
                    onSubmit={(e) => handleCreateSub(e, dept.id)}
                    className="bg-neutral-950 border border-neutral-800 rounded-xl p-2 flex gap-2"
                  >
                    <input
                      type="text"
                      autoFocus
                      required
                      value={newSubName}
                      onChange={(e) => setNewSubName(e.target.value)}
                      placeholder={`Sub-Department in ${dept.name} (e.g. Cooking Oil, Maize Meal)`}
                      className="flex-1 min-h-[36px] bg-neutral-900 border border-neutral-700 rounded-lg px-2.5 text-[12px] text-white focus:border-emerald-500 focus:outline-hidden"
                    />
                    <button
                      type="submit"
                      className="min-h-[36px] px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[12px] font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingSubForDeptId(null)}
                      className="min-h-[36px] px-2 bg-neutral-800 text-neutral-300 rounded-lg text-[12px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </form>
                )}

                {/* Sub-Departments List */}
                {dept.subDepartments.length === 0 ? (
                  <p className="text-[11px] text-neutral-500 pl-2">
                    No sub-departments yet. Tap &ldquo;+ Add Sub-Department&rdquo; to add one.
                  </p>
                ) : (
                  <div className="space-y-1.5 pl-2 border-l-2 border-neutral-800">
                    {dept.subDepartments.map((sub) => {
                      const subProdCount =
                        productCounts.subCounts.get(`${dept.id}:${sub.id}`) ?? 0;
                      const isEditingThisSub =
                        editingSub?.deptId === dept.id && editingSub?.subId === sub.id;

                      return (
                        <div
                          key={sub.id}
                          className="bg-neutral-950 border border-neutral-800/90 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[12px]"
                        >
                          {isEditingThisSub ? (
                            <div className="flex-1 flex items-center gap-1.5">
                              <input
                                type="text"
                                autoFocus
                                value={editingSub.name}
                                onChange={(e) =>
                                  setEditingSub({
                                    ...editingSub,
                                    name: e.target.value,
                                  })
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSaveSubEdit();
                                  }
                                }}
                                className="flex-1 min-h-[32px] bg-neutral-900 border border-emerald-600 rounded-lg px-2 text-white text-[12px] font-semibold focus:outline-hidden"
                              />
                              <button
                                type="button"
                                onClick={handleSaveSubEdit}
                                className="min-h-[32px] px-2.5 bg-emerald-600 text-white rounded-lg font-bold text-[11px] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingSub(null)}
                                className="min-h-[32px] px-2 bg-neutral-800 text-neutral-300 rounded-lg cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingSub({
                                    deptId: dept.id,
                                    subId: sub.id,
                                    name: sub.name,
                                  })
                                }
                                className="min-w-0 text-left flex items-center gap-1.5 cursor-pointer hover:text-emerald-400"
                              >
                                <span className="font-semibold text-neutral-200 truncate">
                                  {sub.name}
                                </span>
                                <span className="text-[11px] font-mono text-neutral-500">
                                  ({subProdCount})
                                </span>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingSub({
                                      deptId: dept.id,
                                      subId: sub.id,
                                      name: sub.name,
                                    })
                                  }
                                  className="h-7 w-7 bg-neutral-900 hover:bg-neutral-800 text-neutral-300 rounded-lg flex items-center justify-center cursor-pointer"
                                  title="Edit Sub-Department"
                                >
                                  <Edit2 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSub(dept.id, sub.id)}
                                  className={`h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer ${
                                    subProdCount > 0
                                      ? 'bg-neutral-900 text-neutral-600 hover:text-amber-400'
                                      : 'bg-neutral-900 hover:bg-rose-950/70 text-neutral-400 hover:text-rose-400'
                                  }`}
                                  title={
                                    subProdCount > 0
                                      ? `Blocked: ${subProdCount} product(s) assigned`
                                      : 'Delete Sub-Department'
                                  }
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
