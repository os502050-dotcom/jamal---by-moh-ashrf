import React from 'react';
import { formatEgp } from '../../lib/finance/money';
import { activeOrgNameModule } from '../../lib/tenant/activeOrgName';
import type { PositionMap, StaffMember, WorkflowStep } from './types';

export interface AdministrativeStructurePdfTemplatesProps {
  positions: PositionMap;
  workflowSteps: WorkflowStep[];
  staffList: StaffMember[];
}

export function AdministrativeStructurePdfTemplates({ positions, workflowSteps, staffList }: AdministrativeStructurePdfTemplatesProps) {
  return (
          <div id="pdf-hidden-print-template" style={{ position: 'absolute', left: '-9999px', top: '0', width: '800px', backgroundColor: '#ffffff', color: '#0f172a', direction: 'rtl', textAlign: 'right', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
            
            {/* Helper Header for PDF */}
            {(() => {
              const renderHeader = (title: string, sectionNum: string) => (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2.5px solid #0f172a', paddingBottom: '12px', marginBottom: '22px' }}>
                  <div>
                    <p style={{ fontSize: '13px', fontWeight: '900', color: '#0f172a', margin: '0' }}>منصة ومبادرة "{activeOrgNameModule}" لأعمال التكافل والتنمية</p>
                    <p style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', margin: '2px 0 0 0' }}>اللائحة الداخلية لتنظيم وتوصيف العمل الإداري والأمان الرقمي</p>
                  </div>
                  <div style={{ textAlign: 'left' }}>
                    <span style={{ fontSize: '10px', fontWeight: '900', padding: '5px 12px', backgroundColor: '#f1f5f9', color: '#1e293b', borderRadius: '8px', border: '1.5px solid #cbd5e1', whiteSpace: 'nowrap' }}>
                      {sectionNum} // وثيقة معتمدة
                    </span>
                  </div>
                </div>
              );
    
              const renderFooter = (num: number) => (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1.5px solid #e2e8f0', paddingTop: '10px', marginTop: '15px', fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>
                  <div>المرجع التنظيمي والحوكمة لمنصة ومشروع {activeOrgNameModule}</div>
                  <div style={{ fontWeight: '900', color: '#0f172a' }}>الصفحة {num} من 9</div>
                  <div>تاريخ الاعتماد والمصادقة: {new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
                </div>
              );
    
              // Page size variables: width 800px, height 1130px (A4)
              const pageStyles: React.CSSProperties = {
                width: '800px',
                height: '1125px',
                padding: '40px',
                boxSizing: 'border-box',
                backgroundColor: '#ffffff',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: '1.5px solid #cbd5e1',
                margin: '0 auto 20px auto',
                position: 'relative'
              };
    
              return (
                <>
                  {/* PAGE 1: COVER & ADMINISTRATIVE APPARATUS HARMONY */}
                  <div id="pdf-print-page-1" style={pageStyles}>
                    {renderHeader("الجهاز الإداري العام", "الباب الأول")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 20px' }}>
                      <div style={{ textAlign: 'center', margin: '15px 0 35px 0' }}>
                        <span style={{ fontSize: '11px', fontWeight: '900', color: '#10b981', backgroundColor: '#ecfdf5', padding: '6px 16px', borderRadius: '20px', border: '1.5px solid #a7f3d0' }}>
                          وثيقة الحوكمة الإدارية المتكاملة
                        </span>
                        <h1 style={{ fontSize: '24px', fontWeight: '900', color: '#0f172a', margin: '20px 0 10px 0', lineHeight: '1.3' }}>
                          اللائحة التنظيمية لترتيب الرتب الإدارية وتوزيع المسؤوليات
                        </h1>
                        <p style={{ fontSize: '12px', fontWeight: 'bold', color: '#475569', maxWidth: '600px', margin: '0 auto' }}>
                          كود الأمانة الفنية والفصل الوظيفي المعتمدة لمنصة "{activeOrgNameModule}" للتكافل والعمل التنموي
                        </p>
                      </div>
    
                      <div style={{ border: '2px dashed #e2e8f0', borderRadius: '20px', padding: '25px', backgroundColor: '#f8fafc', marginBottom: '25px' }}>
                        <h3 style={{ fontSize: '13px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #cbd5e1', paddingBottom: '8px', marginBottom: '16px' }}>
                          المخطط الهيكلي الهرمي لتشكيل الفريق الإداري للمنصة:
                        </h3>
    
                        {/* Hierarchy flow blocks */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', padding: '10px 15px', backgroundColor: '#fff', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                            <div style={{ padding: '8px', backgroundColor: '#fef3c7', color: '#b45309', fontWeight: 'bold', borderRadius: '8px', fontSize: '11px' }}>رئيس مجلس الإدارة</div>
                            <div style={{ fontSize: '11px', color: '#334155', fontWeight: '600' }}>السلطة الاعتمادية الاستراتيجية العليا وكافة الصلاحيات المالية والإدارية الشاملة.</div>
                          </div>
    
                          <div style={{ display: 'flex', gap: '10px' }}>
                            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', backgroundColor: '#eff6ff', border: '1.5px solid #bfdbfe', borderRadius: '12px' }}>
                              <div style={{ fontWeight: '900', color: '#1d4ed8', fontSize: '11px' }}>المدير الإداري للمنصة</div>
                              <p style={{ fontSize: '10.5px', color: '#1e3a8a', margin: '0', pointerEvents: 'none' }}>متابعة الحالات، فرز الاستمارات، الإشراف على المدخلين والباحثين، وقرار القبول الإداري الفني للتكافل.</p>
                            </div>
    
                            <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', backgroundColor: '#ecfdf5', border: '1.5px solid #a7f3d0', borderRadius: '12px' }}>
                              <div style={{ fontWeight: '900', color: '#047857', fontSize: '11px' }}>المدير المالي والصندوق</div>
                              <p style={{ fontSize: '10.5px', color: '#064e3b', margin: '0', pointerEvents: 'none' }}>إدارة الميزانيات، مراجعة غطاء البنود والمشاريع، التراجع الحسابي الفوري، وتأمين الصرف وحالة الدفع.</p>
                            </div>
                          </div>
    
                          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', padding: '10px 15px', backgroundColor: '#fff', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                            <div style={{ padding: '6px 10px', backgroundColor: '#f3e8ff', color: '#7e22ce', fontWeight: 'bold', borderRadius: '8px', fontSize: '11px' }}>قسم إدخال البيانات</div>
                            <div style={{ fontSize: '11px', color: '#334155', fontWeight: '600' }}>مراجعة تدقيق الأوراق الثبوتية جغرافياً وعائلياً من الباحثين، وأرشتفتها الكترونياً بصور مشفرة.</div>
                          </div>
    
                          <div style={{ display: 'flex', alignItems: 'center', gap: '15px', padding: '10px 15px', backgroundColor: '#fff', border: '1.5px solid #e2e8f0', borderRadius: '12px' }}>
                            <div style={{ padding: '6px 10px', backgroundColor: '#ccfbf1', color: '#0f766e', fontWeight: 'bold', borderRadius: '8px', fontSize: '11px' }}>قسم البحث الميداني</div>
                            <div style={{ fontSize: '11px', color: '#334155', fontWeight: '600' }}>طاقم النزول العيني والمقابلة المباشرة وجمع الأوراق لضمان تطابق الفئات للغارمين أو طلاب العلم.</div>
                          </div>
                        </div>
                      </div>
    
                      <p style={{ fontSize: '11px', color: '#475569', lineHeight: '1.6', textAlign: 'justify', margin: '0' }}>
                        <b>فلسفة الحوكمة:</b> تعتمد هذه البنية الإدارية المتكاملة على عزل الصلاحيات المتداخلة. يمنع منعا باتا إدخال وقبول وصرف أي معاملة مالية من نفس الشخص، بل تتطلب الدورة تتابعاً من الباحثين (المعاينة)، لمدخلي البيانات (التأكد والرقمنة)، ثم المدير الإداري (حكم الاستحقاق)، والمدير المالي (تأمين الحسابات والصرف)، ورئيس مجلس الإدارة (الرقابة الممنهجة والاعتماد).
                      </p>
                    </div>
    
                    {renderFooter(1)}
                  </div>
    
                  {/* PAGE 2: CHAIRMAN POSITION CHARTER */}
                  <div id="pdf-print-page-2" style={pageStyles}>
                    {renderHeader("رئيس مجلس الإدارة", "الباب الثاني")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ backgroundColor: '#fffbeb', border: '1.5px solid #fde68a', borderRadius: '16px', padding: '15px 20px' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#78350f', margin: '0' }}>بطاقة توصيف رتبة (1): رئيس مجلس الإدارة</h2>
                        <p style={{ fontSize: '11px', color: '#92400e', margin: '4px 0 0 0', fontWeight: 'bold' }}>الدرجة الوظيفية: الإدارة العليا القصوى والاعتماد النهائي الفوري</p>
                      </div>
    
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>المرجع الإداري المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>المجلس العام والجهات الرقابية الحكومية</p>
                        </div>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>يخضع لإشرافه المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>المدير الإداري، المدير المالي، وكافة الوحدات</p>
                        </div>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            النظرة العامة للدور والمسؤولية:
                          </h3>
                          <p style={{ fontSize: '11px', color: '#334155', lineHeight: '1.5', margin: '0' }}>
                            {positions.chairman.description}
                          </p>
                        </div>
    
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            الاختصاصات والمهام التفصيلية المعتمدة:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {positions.chairman.coreDuties.map((duty, idx) => (
                              <li key={idx} style={{ fontSize: '10.5px', color: '#334155', lineHeight: '1.4' }}>{duty}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ backgroundColor: '#f1f5f9', padding: '15px', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
                          <h3 style={{ fontSize: '12px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>
                            🔐 صلاحيات ومستوى الوصول الإلكتروني بمنصة {activeOrgNameModule}:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {positions.chairman.systemPrivileges.map((priv, idx) => (
                              <li key={idx} style={{ fontSize: '10px', color: '#334155', fontWeight: 'bold' }}>{priv}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ padding: '10px 15px', backgroundColor: '#fef3c7', border: '1px solid #fde68a', borderRadius: '8px', fontSize: '10px', color: '#78350f', fontWeight: 'bold' }}>
                          💡 التوجيه والنصيحة التنظيمية: {positions.chairman.advice}
                        </div>
                      </div>
                    </div>
    
                    {renderFooter(2)}
                  </div>
    
                  {/* PAGE 3: ADMINISTRATIVE DIRECTOR CHART */}
                  <div id="pdf-print-page-3" style={pageStyles}>
                    {renderHeader("المدير الإداري للمنصة", "الباب الثالث")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ backgroundColor: '#eff6ff', border: '1.5px solid #bfdbfe', borderRadius: '16px', padding: '15px 20px' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#1e3a8a', margin: '0' }}>بطاقة توصيف رتبة (2): المدير الإداري للمنصة</h2>
                        <p style={{ fontSize: '11px', color: '#1d4ed8', margin: '4px 0 0 0', fontWeight: 'bold' }}>الدرجة الوظيفية: الإدارية التكتيكية القيادية والفرز التكميلي</p>
                      </div>
    
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>المرجع الإداري المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>رئيس مجلس الإدارة</p>
                        </div>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>يخضع لإشرافه المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>قسم إدخال البيانات، قسم البحث الميداني</p>
                        </div>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            النظرة العامة للدور والمسؤولية:
                          </h3>
                          <p style={{ fontSize: '11px', color: '#334155', lineHeight: '1.5', margin: '0' }}>
                            {positions.admin_director.description}
                          </p>
                        </div>
    
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            الاختصاصات والمهام التفصيلية المعتمدة:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {positions.admin_director.coreDuties.map((duty, idx) => (
                              <li key={idx} style={{ fontSize: '10.5px', color: '#334155', lineHeight: '1.4' }}>{duty}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ backgroundColor: '#f1f5f9', padding: '15px', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
                          <h3 style={{ fontSize: '12px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>
                            🔐 صلاحيات ومستوى الوصول الإلكتروني بمنصة {activeOrgNameModule}:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {positions.admin_director.systemPrivileges.map((priv, idx) => (
                              <li key={idx} style={{ fontSize: '10px', color: '#334155', fontWeight: 'bold' }}>{priv}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ padding: '10px 15px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', fontSize: '10px', color: '#1d4ed8', fontWeight: 'bold' }}>
                          💡 التوجيه والنصيحة التنظيمية: {positions.admin_director.advice}
                        </div>
                      </div>
                    </div>
    
                    {renderFooter(3)}
                  </div>
    
                  {/* PAGE 4: FINANCE DIRECTOR CHART */}
                  <div id="pdf-print-page-4" style={pageStyles}>
                    {renderHeader("المدير المالي والصندوق", "الباب الرابع")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ backgroundColor: '#ecfdf5', border: '1.5px solid #a7f3d0', borderRadius: '16px', padding: '15px 20px' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#064e3b', margin: '0' }}>بطاقة توصيف رتبة (2 مكرر): المدير المالي والصندوق</h2>
                        <p style={{ fontSize: '11px', color: '#047857', margin: '4px 0 0 0', fontWeight: 'bold' }}>الدرجة الوظيفية: الإدارة الاقتصادية والرقابة الحسابية والتأمين</p>
                      </div>
    
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>المرجع الإداري المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>رئيس مجلس الإدارة</p>
                        </div>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>يخضع لإشرافه المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>المحاسبين المساعدين، ورواتب الموظفين واللوائح</p>
                        </div>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            النظرة العامة للدور والمسؤولية:
                          </h3>
                          <p style={{ fontSize: '11px', color: '#334155', lineHeight: '1.5', margin: '0' }}>
                            {positions.finance_director.description}
                          </p>
                        </div>
    
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            الاختصاصات والمهام التفصيلية المعتمدة:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {positions.finance_director.coreDuties.map((duty, idx) => (
                              <li key={idx} style={{ fontSize: '10.5px', color: '#334155', lineHeight: '1.4' }}>{duty}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ backgroundColor: '#f1f5f9', padding: '15px', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
                          <h3 style={{ fontSize: '12px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>
                            🔐 صلاحيات ومستوى الوصول الإلكتروني بمنصة {activeOrgNameModule}:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {positions.finance_director.systemPrivileges.map((priv, idx) => (
                              <li key={idx} style={{ fontSize: '10px', color: '#334155', fontWeight: 'bold' }}>{priv}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ padding: '10px 15px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '8px', fontSize: '10px', color: '#047857', fontWeight: 'bold' }}>
                          💡 التوجيه والنصيحة التنظيمية: {positions.finance_director.advice}
                        </div>
                      </div>
                    </div>
    
                    {renderFooter(4)}
                  </div>
    
                  {/* PAGE 5: DATA ENTRY DIVISION */}
                  <div id="pdf-print-page-5" style={pageStyles}>
                    {renderHeader("مدخل بيانات وأرشيف إلكتروني", "الباب الخامس")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ backgroundColor: '#f3e8ff', border: '1.5px solid #e9d5ff', borderRadius: '16px', padding: '15px 20px' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#581c87', margin: '0' }}>بطاقة توصيف رتبة (3): مدخل بيانات / الأرشيف الرقمي</h2>
                        <p style={{ fontSize: '11px', color: '#7e22ce', margin: '4px 0 0 0', fontWeight: 'bold' }}>الدرجة الوظيفية: الكادر الفني التنفيذي والأرشفة المشفرة المعتمدة</p>
                      </div>
    
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>المرجع الإداري المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>المدير الإداري للمنصة</p>
                        </div>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>يخضع لإشرافه وقنواته:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>لا يوجد قنوات مباشرة (منفذ تقني)</p>
                        </div>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            النظرة العامة للدور والمسؤولية:
                          </h3>
                          <p style={{ fontSize: '11px', color: '#334155', lineHeight: '1.5', margin: '0' }}>
                            {positions.data_entry.description}
                          </p>
                        </div>
    
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            الاختصاصات والمهام التفصيلية المعتمدة:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {positions.data_entry.coreDuties.map((duty, idx) => (
                              <li key={idx} style={{ fontSize: '10.5px', color: '#334155', lineHeight: '1.4' }}>{duty}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ backgroundColor: '#f1f5f9', padding: '15px', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
                          <h3 style={{ fontSize: '12px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>
                            🔐 صلاحيات ومستوى الوصول الإلكتروني بمنصة {activeOrgNameModule}:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {positions.data_entry.systemPrivileges.map((priv, idx) => (
                              <li key={idx} style={{ fontSize: '10px', color: '#334155', fontWeight: 'bold' }}>{priv}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ padding: '10px 15px', backgroundColor: '#f3e8ff', border: '1px solid #e9d5ff', borderRadius: '8px', fontSize: '10px', color: '#7e22ce', fontWeight: 'bold' }}>
                          💡 التوجيه والنصيحة التنظيمية: {positions.data_entry.advice}
                        </div>
                      </div>
                    </div>
    
                    {renderFooter(5)}
                  </div>
    
                  {/* PAGE 6: FIELD RESEARCHER DIVISION */}
                  <div id="pdf-print-page-6" style={pageStyles}>
                    {renderHeader("باحث اجتماعي وميداني", "الباب السادس")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ backgroundColor: '#ccfbf1', border: '1.5px solid #99f6e4', borderRadius: '16px', padding: '15px 20px' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#0d9488', margin: '0' }}>بطاقة توصيف رتبة (4): باحث اجتماعي ميداني عيني</h2>
                        <p style={{ fontSize: '11px', color: '#0f766e', margin: '4px 0 0 0', fontWeight: 'bold' }}>الدرجة الوظيفية: كادر المعاينة العينية والتوثيق والتحقيق الميداني</p>
                      </div>
    
                      <div style={{ display: 'flex', gap: '10px' }}>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>المرجع الإداري المباشر:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>المدير الإداري للمنصة</p>
                        </div>
                        <div style={{ flex: '1', backgroundColor: '#f8fafc', padding: '12px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                          <span style={{ fontSize: '9.5px', fontWeight: 'bold', color: '#64748b' }}>يخضع لإشرافه وقنواته:</span>
                          <p style={{ fontSize: '11px', fontWeight: '900', color: '#0f172a', margin: '3px 0 0 0' }}>لا يوجد (منصب ميداني استقصائي)</p>
                        </div>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            النظرة العامة للدور والمسؤولية:
                          </h3>
                          <p style={{ fontSize: '11px', color: '#334155', lineHeight: '1.5', margin: '0' }}>
                            {positions.field_researcher.description}
                          </p>
                        </div>
    
                        <div>
                          <h3 style={{ fontSize: '12.5px', fontWeight: '900', color: '#0f172a', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '4px', marginBottom: '8px' }}>
                            الاختصاصات والمهام التفصيلية المعتمدة:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {positions.field_researcher.coreDuties.map((duty, idx) => (
                              <li key={idx} style={{ fontSize: '10.5px', color: '#334155', lineHeight: '1.4' }}>{duty}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ backgroundColor: '#f1f5f9', padding: '15px', borderRadius: '12px', border: '1.5px solid #e2e8f0' }}>
                          <h3 style={{ fontSize: '12px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>
                            🔐 صلاحيات ومستوى الوصول الإلكتروني بمنصة {activeOrgNameModule}:
                          </h3>
                          <ul style={{ margin: '0', paddingRight: '15px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            {positions.field_researcher.systemPrivileges.map((priv, idx) => (
                              <li key={idx} style={{ fontSize: '10px', color: '#334155', fontWeight: 'bold' }}>{priv}</li>
                            ))}
                          </ul>
                        </div>
    
                        <div style={{ padding: '10px 15px', backgroundColor: '#ccfbf1', border: '1px solid #99f6e4', borderRadius: '8px', fontSize: '10px', color: '#0f766e', fontWeight: 'bold' }}>
                          💡 التوجيه والنصيحة التنظيمية: {positions.field_researcher.advice}
                        </div>
                      </div>
                    </div>
    
                    {renderFooter(6)}
                  </div>
    
                  {/* PAGE 7: JOURNEY MAP & WORKFLOW STAGES */}
                  <div id="pdf-print-page-7" style={pageStyles}>
                    {renderHeader("الدورة الإجرائية ومسار الحالة", "الباب السابع")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ textAlign: 'center' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a', margin: '0' }}>الدليل الإجرائي لمراحل معالجة المساعدات ورصد الضمان الاجتماعي</h2>
                        <p style={{ fontSize: '10.5px', color: '#64748b', margin: '2px 0 0 0' }}>التسلسل التتابعي غير القابل لإعادة الخطوات للخلف لتثبيت الصرف</p>
                      </div>
    
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {workflowSteps.map((step, idx) => {
                          const colors = [
                            { border: '#99f6e4', bg: '#f0fdfa', titleColor: '#0f766e', accent: '#0d9488' },
                            { border: '#d8b4fe', bg: '#faf5ff', titleColor: '#7e22ce', accent: '#a855f7' },
                            { border: '#bae6fd', bg: '#f0f9ff', titleColor: '#1d4ed8', accent: '#38bdf8' },
                            { border: '#a7f3d0', bg: '#f0fdf4', titleColor: '#047857', accent: '#10b981' },
                            { border: '#fde68a', bg: '#fffbeb', titleColor: '#b45309', accent: '#fbbf24' }
                          ][idx];
                          
                          return (
                            <div key={idx} style={{ border: `1.5px solid ${colors.border}`, backgroundColor: colors.bg, borderRadius: '12px', padding: '12px 15px', display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                              <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: colors.accent, color: '#fff', fontSize: '14px', fontWeight: 'bolder', display: 'flex', alignItems: 'center', flexShrink: '0', justifyContent: 'center', alignSelf: 'center' }}>
                                {idx + 1}
                              </div>
                              <div style={{ flex: '1' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                  <h4 style={{ fontSize: '11.5px', fontWeight: '950', color: colors.titleColor, margin: '0' }}>{step.title}</h4>
                                  <span style={{ fontSize: '9px', fontWeight: 'bold', color: '#64748b' }}>المدة: {step.delay}</span>
                                </div>
                                <p style={{ fontSize: '10.5px', fontWeight: 'bold', color: '#334155', margin: '0 0 4px 0' }}>المكلف التنفيذي: {step.actor}</p>
                                <p style={{ fontSize: '10px', color: '#475569', margin: '0', pointerEvents: 'none', lineHeight: '1.4' }}>{step.desc}</p>
                                <div style={{ marginTop: '5px', fontSize: '9px', fontWeight: 'bold', color: '#1e293b' }}>
                                  📦 المخرج الإجرائي: <span style={{ textDecoration: 'underline' }}>{step.status}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
    
                    {renderFooter(7)}
                  </div>
    
                  {/* PAGE 8: PRIVILEGES ALIGNMENT MATRIX */}
                  <div id="pdf-print-page-8" style={pageStyles}>
                    {renderHeader("مصفوفة الصلاحيات الفنية", "الباب الثامن")}
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                      <div style={{ textAlign: 'center' }}>
                        <h2 style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a', margin: '0' }}>مصفوفة حوكمة الأنظمة والخصوصية والأمن السيبراني لمستندات الغارمين</h2>
                        <p style={{ fontSize: '10.5px', color: '#64748b', margin: '2px 0 0 0' }}>مستويات ومحددات تداخل الولوج وصلاحية الإقرار المالي بمشروعات {activeOrgNameModule}</p>
                      </div>
    
                      <table style={{ width: '100%', borderCollapse: 'collapse', border: '1.5px solid #000000', direction: 'rtl', margin: '15px 0' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#f1f5f9' }}>
                            <th style={{ border: '1.5px solid #000000', padding: '10px 8px', fontSize: '11px', fontWeight: 'bold', textAlign: 'right' }}>المنصب والـ Role</th>
                            <th style={{ border: '1.5px solid #000000', padding: '10px 8px', fontSize: '10px', fontWeight: 'bold', textAlign: 'center' }}>رؤية وتحديث الحالات</th>
                            <th style={{ border: '1.5px solid #050505', padding: '10px 8px', fontSize: '10px', fontWeight: 'bold', textAlign: 'center' }}>الملفات الطبية/الخاصة</th>
                            <th style={{ border: '1.5px solid #000000', padding: '10px 8px', fontSize: '10px', fontWeight: 'bold', textAlign: 'center' }}>رفع المستندات الميدانية</th>
                            <th style={{ border: '1.5px solid #000000', padding: '10px 8px', fontSize: '10px', fontWeight: 'bold', textAlign: 'center' }}>القبول الإداري</th>
                            <th style={{ border: '1.5px solid #000000', padding: '10px 8px', fontSize: '10px', fontWeight: 'bold', textAlign: 'center' }}>الصرف المالي والموازنة</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr style={{ background: '#ffffff' }}>
                            <td style={{ border: '1.5px solid #000000', padding: '8px 10px', fontSize: '10.5px', fontWeight: 'bold' }}>رئيس مجلس الإدارة</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ كاملة</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ كاملة</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ كاملة</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ اعتماد علوي</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ إشراف فوري</td>
                          </tr>
                          <tr style={{ background: '#f8fafc' }}>
                            <td style={{ border: '1.5px solid #000000', padding: '8px 10px', fontSize: '10.5px', fontWeight: 'bold' }}>المدير المالي والصندوق</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#334155' }}>✔ تعديل مالي</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر رصد</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر رفع</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر قرار</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ تحكم كامل</td>
                          </tr>
                          <tr style={{ background: '#ffffff' }}>
                            <td style={{ border: '1.5px solid #000000', padding: '8px 10px', fontSize: '10.5px', fontWeight: 'bold' }}>المدير الإداري</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ قبول وفلترة</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ عرض كامل</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#334155' }}>✔ مراجعة وتعديل</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ قبول استحقاق</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر صرف</td>
                          </tr>
                          <tr style={{ background: '#f8fafc' }}>
                            <td style={{ border: '1.5px solid #000000', padding: '8px 10px', fontSize: '10.5px', fontWeight: 'bold' }}>مدخلي البيانات</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ إضافة وتحديد</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر رصد</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', fontWeight: 'bold', color: '#15803d' }}>✔ رفع المرفق</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر قرار</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر صرف</td>
                          </tr>
                          <tr style={{ background: '#ffffff' }}>
                            <td style={{ border: '1.5px solid #000000', padding: '8px 10px', fontSize: '10.5px', fontWeight: 'bold' }}>الباحث الميداني</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#334155' }}>✔ عرض الحالات</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر رصد</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#334155' }}>✔ أدلة وقواعد</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر قرار</td>
                            <td style={{ border: '1.5px solid #000000', padding: '8px', fontSize: '9.5px', textAlign: 'center', color: '#b91c1c' }}>✖ حظر صرف</td>
                          </tr>
                        </tbody>
                      </table>
    
                      <div style={{ padding: '15px', backgroundColor: '#f8fafc', border: '1.5px solid #cbd5e1', borderRadius: '12px' }}>
                        <h4 style={{ fontSize: '11.5px', fontWeight: '900', color: '#0f172a', margin: '0 0 6px 0' }}>ملاحظات الأمان والخصوصية وحظر تعارض المصالح:</h4>
                        <p style={{ fontSize: '10px', color: '#334155', lineHeight: '1.5', margin: '0', pointerEvents: 'none' }}>
                          1. يتم تسيير سجل الرصد والنشاطات (Action Logs) فوراً وبدون القدرة على التعطيل لتسجيل العمليات الإدارية والمالية بدقة مع إيضاح التوقيت والـ IP.<br />
                          2. لا يملك أي موظف في قسم إدخال البيانات أو الأبحاث صلاحيات تغيير مقدار الاستحقاق المالي للحالة منفرداً بأي من الأحوال.<br />
                          3. في الحالات العائلية لحالات الكوادر (أقرباء الدرجة الأولى حتى الرابعة للباحث أو المدخل)، يتم إيقاف المعالجة الذاتية وإحالتها لزميل أخر فوراً لمنع تعارض المصالح والشفافية التامة لأموال المتكافلين.
                        </p>
                      </div>
                    </div>
    
                    {renderFooter(8)}
                  </div>
    
                  {/* PAGE 9: CURRENT INTERACTIVE REWARDS & SIGNATURES */}
                  <div id="pdf-print-page-9" style={{ ...pageStyles, padding: '24px 35px', height: '1125px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    {/* Elegant Custom Header for Single Page Print */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '3.5px double #0f172a', paddingBottom: '14px', marginBottom: '16px' }}>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ fontSize: '16px', fontWeight: '950', color: '#1e3a8a', margin: '0 0 4px 0', letterSpacing: 'normal', lineHeight: '1.6' }}>برنامج ومبادرة "{activeOrgNameModule}" لأعمال التكافل والتنمية</p>
                        <p style={{ fontSize: '11.5px', fontWeight: '900', color: '#475569', margin: '0', letterSpacing: 'normal', lineHeight: '1.5' }}>كشف توزيع الموازنات والرواتب والمكافآت المعتمد والموثق</p>
                      </div>
                      <div style={{ textAlign: 'left' }}>
                        <span style={{ fontSize: '11px', fontWeight: '950', padding: '6px 14px', backgroundColor: '#ecfdf5', color: '#047857', borderRadius: '8px', border: '2px solid #a7f3d0', whiteSpace: 'nowrap' }}>
                          وثيقة رسمية معتمدة
                        </span>
                      </div>
                    </div>
                    
                    <div style={{ flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '15px' }}>
                      <div style={{ textAlign: 'center', marginBottom: '10px' }}>
                        <h2 style={{ fontSize: '18px', fontWeight: '950', color: '#0f172a', margin: '0 0 6px 0', letterSpacing: 'normal', lineHeight: '1.6' }}>كشف توزيع رواتب ومكافآت الكادر الإداري والتنظيمي للبرنامج</h2>
                        <p style={{ fontSize: '12px', color: '#1e293b', margin: '0', fontWeight: '900', letterSpacing: 'normal', lineHeight: '1.6' }}>سجل البيانات المالي لتسيير موازنات صندوق برامج "{activeOrgNameModule}" للعمل الإنساني والضمان الاجتماعي</p>
                      </div>
    
                      <table style={{ width: '100%', borderCollapse: 'collapse', border: '2.5px solid #0f172a', direction: 'rtl', margin: '2px 0' }}>
                        <thead>
                          <tr style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                            <th style={{ border: '1.5px solid #0f172a', padding: '10px 4px', fontSize: '12.5px', textAlign: 'center', width: '38px', fontWeight: '950' }}>#</th>
                            <th style={{ border: '1.5px solid #0f172a', padding: '10px 10px', fontSize: '12.5px', textAlign: 'right', fontWeight: '950', width: '160px' }}>المسمى الوظيفي والدرجة</th>
                            <th style={{ border: '1.5px solid #0f172a', padding: '10px 10px', fontSize: '12.5px', textAlign: 'right', fontWeight: '950', width: '215px' }}>الاسم الكامل المعتمد للكوادر</th>
                            <th style={{ border: '1.5px solid #0f172a', padding: '10px 10px', fontSize: '11.5px', textAlign: 'right', fontWeight: '950' }}>الدور والمسؤولية الإجرائية المباشرة</th>
                            <th style={{ border: '1.5px solid #0f172a', padding: '10px 10px', fontSize: '12.5px', textAlign: 'center', width: '135px', fontWeight: '950' }}>المكافأة الدورية (ج.م)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {staffList.map((person, idx) => (
                            <tr key={person.id} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td style={{ border: '1.5px solid #0f172a', padding: '6px 4px', fontSize: '11.5px', textAlign: 'center', fontWeight: '950', color: '#0f172a' }}>{idx + 1}</td>
                              <td style={{ border: '1.5px solid #0f172a', padding: '6px 10px', fontSize: '11.5px', fontWeight: '950', color: '#0f172a' }}>{person.title}</td>
                              <td style={{ border: '1.5px solid #0f172a', padding: '6px 10px', fontSize: '11.5px', fontWeight: '950', color: person.name ? '#1e3a8a' : '#55647a' }}>
                                {person.name ? person.name : '(لم يُدّوّن الاسم بعد - بانتظار الاعتماد المالي)'}
                              </td>
                              <td style={{ border: '1.5px solid #0f172a', padding: '6px 10px', fontSize: '11px', fontWeight: 'bold', color: '#1e293b', lineHeight: '1.3' }}>{person.desc}</td>
                              <td style={{ border: '1.5px solid #0f172a', padding: '6px 10px', fontSize: '12.5px', textAlign: 'center', fontWeight: '950', fontFamily: 'monospace', color: '#0f172a' }}>
                                {person.reward ? formatEgp(parseFloat(person.reward)) : '0'} ج.م
                              </td>
                            </tr>
                          ))}
                          <tr style={{ backgroundColor: '#f1f5f9' }}>
                            <td colSpan={4} style={{ border: '2.5px solid #0f172a', padding: '11px 12px', fontSize: '13px', textAlign: 'left', fontWeight: '950', color: '#0f172a' }}>
                              إجمالي رواتب ومكافآت الطاقم الإداري الدورية شهرياً للبرنامج بالكامل:
                            </td>
                            <td style={{ border: '2.5px solid #0f172a', padding: '11px 12px', fontSize: '14.5px', textAlign: 'center', fontWeight: '950', color: '#15803d', backgroundColor: '#ecfdf5' }}>
                              {formatEgp(staffList.reduce((sum, item) => sum + (parseFloat(item.reward) || 0), 0))} ج.م
                            </td>
                          </tr>
                        </tbody>
                      </table>
                      
                      {/* Dynamic Signature and Seal Section */}
                      <div style={{ display: 'flex', justifyContent: 'space-between', border: '2px solid #0f172a', borderRadius: '14px', padding: '14px 20px', backgroundColor: '#fafafa', marginTop: '4px' }}>
                        <div style={{ textAlign: 'right', flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '15px' }}>
                          <div>
                            <p style={{ fontSize: '12.5px', fontWeight: '950', color: '#1e3a8a', margin: '0 0 4px 0' }}>✍️ إعداد ومصادقة المدير المالي والصندوق:</p>
                            <p style={{ fontSize: '11.5px', color: '#0f172a', margin: '0', fontWeight: '900' }}>أسم المسؤول المالي: <span style={{ fontWeight: '950', color: '#0f172a', textDecoration: 'underline' }}>{staffList.find(s => s.id === 'finance_director')?.name || '...................................................'}</span></p>
                          </div>
                          <div>
                            <p style={{ fontSize: '10px', color: '#334155', margin: '0', fontWeight: '900' }}>التوقيع والمصادقة المالية: ............................................</p>
                          </div>
                        </div>
                        <div style={{ borderLeft: '2px dashed #0f172a', margin: '0 20px' }} />
                        <div style={{ textAlign: 'right', flex: '1', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '15px' }}>
                          <div>
                            <p style={{ fontSize: '12.5px', fontWeight: '950', color: '#1e3a8a', margin: '0 0 4px 0' }}>✍️ اعتماد رئيس مجلس الإدارة للبرنامج:</p>
                            <p style={{ fontSize: '11.5px', color: '#0f172a', margin: '0', fontWeight: '900' }}>أسم رئيس الرئاسة والاعتماد: <span style={{ fontWeight: '950', color: '#0f172a', textDecoration: 'underline' }}>{staffList.find(s => s.id === 'chairman')?.name || '...................................................'}</span></p>
                          </div>
                          <div>
                            <p style={{ fontSize: '10px', color: '#334155', margin: '0', fontWeight: '900' }}>الختم المعتمد والتوقيع: ............................................</p>
                          </div>
                        </div>
                      </div>
                    </div>
    
                    {/* Elegant Minimalist Footer */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '2.5px solid #0f172a', paddingTop: '8px', marginTop: '8px', fontSize: '10px', fontWeight: '950', color: '#0f172a' }}>
                      <div>المرجع الإداري والمالي لمؤسسة ومبادرة "{activeOrgNameModule}" للتنمية والتكافل</div>
                      <div style={{ fontWeight: '950', color: '#0f172a' }}>وثيقة مالية رسمية وحيدة صفحة ١ من ١</div>
                      <div>تاريخ الطباعة: {new Date().toLocaleDateString('ar-EG-u-nu-latn')}</div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
  );
}
