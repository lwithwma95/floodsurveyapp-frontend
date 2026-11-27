import { useEffect, useState } from 'react';
import { FiSearch } from 'react-icons/fi';
import client from '../api/client';
import { input, label, btnSecondary, btnInline } from '../styles/ui';

/**
 * Cascading District -> Block -> Panchayat -> Village -> CLF -> VO -> SHG picker.
 * Calls onChange(selection) with { district_id, block_id, panchayat_id, village_id,
 * clf_code, vo_code, shg_code, shg_name } whenever the selection changes.
 * If `lockDistrict`/`lockBlock` are given (e.g. for a scoped admin/cadre user), those
 * levels are pre-selected and not editable.
 * If `minimal` is true, only District/Block/CLF/VO are shown (no GP/Village/SHG) —
 * used by the cadre registration form, which only needs down to VO.
 */
export default function LocationPicker({ value, onChange, lockDistrict, lockBlock, minimal }) {
  const [districts, setDistricts] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [panchayats, setPanchayats] = useState([]);
  const [villages, setVillages] = useState([]);
  const [clfs, setClfs] = useState([]);
  const [vos, setVos] = useState([]);
  const [shgs, setShgs] = useState([]);
  const [shgSearch, setShgSearch] = useState('');

  const sel = value || {};

  function set(patch) {
    onChange({ ...sel, ...patch });
  }

  useEffect(() => {
    client.get('/lookups/districts').then((r) => setDistricts(r.data));
  }, []);

  useEffect(() => {
    if (sel.district_id) client.get('/lookups/blocks', { params: { district_id: sel.district_id } }).then((r) => setBlocks(r.data));
    else setBlocks([]);
  }, [sel.district_id]);

  useEffect(() => {
    if (sel.block_id) {
      client.get('/lookups/panchayats', { params: { block_id: sel.block_id } }).then((r) => setPanchayats(r.data));
      client.get('/lookups/clf', { params: { block_id: sel.block_id } }).then((r) => setClfs(r.data));
    } else {
      setPanchayats([]);
      setClfs([]);
    }
  }, [sel.block_id]);

  useEffect(() => {
    if (sel.panchayat_id) client.get('/lookups/villages', { params: { panchayat_id: sel.panchayat_id } }).then((r) => setVillages(r.data));
    else setVillages([]);
  }, [sel.panchayat_id]);

  useEffect(() => {
    if (sel.clf_code) client.get('/lookups/vo', { params: { clf_code: sel.clf_code } }).then((r) => setVos(r.data));
    else setVos([]);
  }, [sel.clf_code]);

  useEffect(() => {
    if (!minimal && sel.vo_code) client.get('/lookups/shg', { params: { vo_code: sel.vo_code } }).then((r) => setShgs(r.data));
  }, [minimal, sel.vo_code]);

  function searchShg() {
    if (!shgSearch.trim()) return;
    client.get('/lookups/shg', { params: { search: shgSearch.trim() } }).then((r) => setShgs(r.data));
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className={label}>District *</label>
          <select
            className={input}
            value={sel.district_id || ''}
            disabled={!!lockDistrict}
            onChange={(e) =>
              set({ district_id: e.target.value, block_id: '', panchayat_id: '', village_id: '', clf_code: '', vo_code: '', shg_code: '', shg_name: '' })
            }
          >
            <option value="">Select district</option>
            {districts.map((d) => (
              <option key={d.district_id} value={d.district_id}>{d.district_name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>Block *</label>
          <select
            className={input}
            value={sel.block_id || ''}
            disabled={!!lockBlock || !sel.district_id}
            onChange={(e) =>
              set({ block_id: e.target.value, panchayat_id: '', village_id: '', clf_code: '', vo_code: '', shg_code: '', shg_name: '' })
            }
          >
            <option value="">Select block</option>
            {blocks.map((b) => (
              <option key={b.block_id} value={b.block_id}>{b.block_name}</option>
            ))}
          </select>
        </div>
      </div>

      {!minimal && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label className={label}>Gram Panchayat *</label>
            <select
              className={input}
              value={sel.panchayat_id || ''}
              disabled={!sel.block_id}
              onChange={(e) => set({ panchayat_id: e.target.value, village_id: '' })}
            >
              <option value="">Select GP</option>
              {panchayats.map((p) => (
                <option key={p.panchayat_id} value={p.panchayat_id}>{p.panchayat_name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className={label}>Village *</label>
            <select
              className={input}
              value={sel.village_id || ''}
              disabled={!sel.panchayat_id}
              onChange={(e) => set({ village_id: e.target.value })}
            >
              <option value="">Select village</option>
              {villages.map((v) => (
                <option key={v.village_id} value={v.village_id}>{v.village_name}</option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label className={label}>CLF Name *</label>
          <select
            className={input}
            value={sel.clf_code || ''}
            disabled={!sel.block_id}
            onChange={(e) => set({ clf_code: e.target.value, vo_code: '', shg_code: '', shg_name: '' })}
          >
            <option value="">Select CLF</option>
            {clfs.map((c) => (
              <option key={c.clf_code} value={c.clf_code}>{c.clf_name}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className={label}>VO Name *</label>
          <select
            className={input}
            value={sel.vo_code || ''}
            disabled={!sel.clf_code}
            onChange={(e) => set({ vo_code: e.target.value, shg_code: '', shg_name: '' })}
          >
            <option value="">Select VO</option>
            {vos.map((v) => (
              <option key={v.vo_code} value={v.vo_code}>{v.vo_name}</option>
            ))}
          </select>
        </div>
      </div>

      {!minimal && (
        <div className="flex flex-col gap-1">
          <label className={label}>SHG Name / Code *</label>
          <div className="flex gap-2">
            <input
              className={input}
              placeholder="Search SHG by name or code"
              value={shgSearch}
              onChange={(e) => setShgSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchShg()}
            />
            <button type="button" className={`${btnSecondary} ${btnInline}`} onClick={searchShg}>
              <FiSearch />
            </button>
          </div>
          <select
            className={input}
            value={sel.shg_code || ''}
            disabled={!sel.vo_code && shgs.length === 0}
            onChange={(e) => {
              const s = shgs.find((x) => x.shg_code === e.target.value);
              set({ shg_code: e.target.value, shg_name: s ? s.shg_name : '' });
            }}
          >
            <option value="">Select SHG</option>
            {shgs.map((s) => (
              <option key={s.shg_code} value={s.shg_code}>{s.shg_name} ({s.shg_code})</option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
