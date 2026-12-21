import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { PostingData } from '../../types';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/Card';
import { Loader } from '../../components/Loader';
import styles from './Postings.module.css';
import { APCData, AssignmentData, APC_FIELD_KEYS } from '../../types';

// Fallback mapping when API is not accessible (APCIC staff portal token doesn't have access to admin endpoints)
const FALLBACK_ASSIGNMENT_NAMES: Record<string, string> = {
    'tt': 'Trial Testing',
    'mar-accr': 'March Accreditation',
    'ncee': 'NCEE Examination',
    'gifted': 'Gifted Examination',
    'becep': 'BECE Examination',
    'bece-mrkp': 'BECE Marking',
    'ssce-int': 'SSCE Internal Examination',
    'swapping': 'Swapping',
    'ssce-int-mrk': 'SSCE Internal Marking',
    'oct-accr': 'October Accreditation',
    'ssce-ext': 'SSCE External Examination',
    'ssce-ext-mrk': 'SSCE External Marking',
    'pur-samp': 'Purposive Sampling',
    'int-audit': 'Internal Audit',
    'stock-tk': 'Stock Taking',
};

export function Postings() {
    const { getPostings, getAPC, getAssignments, profile, user, selectedYear, setSelectedYear, availableYears } = useAuth();
    const [postings, setPostings] = useState<PostingData[]>([]);
    const [assignments, setAssignments] = useState<AssignmentData[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [apc, setApc] = useState<APCData | null>(null);

    const loadPostings = useCallback(async () => {
        // Don't fetch if profile hasn't been loaded yet
        if (!profile) return;

        setIsLoading(true);
        try {
            const [postingsData, apcData] = await Promise.all([
                getPostings(selectedYear === 'All' ? undefined : selectedYear),
                getAPC(selectedYear === 'All' ? undefined : selectedYear)
            ]);
            setPostings(postingsData);
            setApc(apcData);

            // Load assignments map from the API
            if (user?.token) {
                try {
                    const assignmentsData = await getAssignments();
                    setAssignments(assignmentsData);
                } catch {
                    // Silently fail - will use fallback mapping
                    console.log('Using fallback assignment names (API not accessible)');
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to load data');
        } finally {
            setIsLoading(false);
        }
    }, [getPostings, getAPC, getAssignments, user?.token, profile, selectedYear]);

    useEffect(() => {
        // Only load data when profile is available
        if (profile) {
            loadPostings();
        }
    }, [loadPostings, profile]);

    if (isLoading) {
        return <Loader fullScreen text="Loading postings..." />;
    }

    // const formatDate = (dateStr: string | null | undefined) => {
    //     if (!dateStr) return '-';
    //     try {
    //         return new Date(dateStr).toLocaleDateString('en-NG', {
    //             day: 'numeric',
    //             month: 'short',
    //             year: 'numeric',
    //         });
    //     } catch {
    //         return dateStr;
    //     }
    // };

    // Calculate total assignments across all postings (always use count)
    // const totalAssignments = postings.reduce((acc, p) => acc + (p.count || 0), 0);
    // Build a code-to-name map from assignments (if available)
    const codeToNameMap: Record<string, string> = { ...FALLBACK_ASSIGNMENT_NAMES };
    assignments.forEach((a) => {
        // Store by lowercase code for case-insensitive matching
        codeToNameMap[a.code.toLowerCase()] = a.name;
    });

    // Get assignment name from code
    const getAssignmentName = (code: string): string => {
        const normalizedCode = code.toLowerCase().trim();
        return codeToNameMap[normalizedCode] || code;
    };

    // Expected number of assignments based on CONRAISS rules:
    // - all category HOD = 4 assignments
    // - conraiss 14 and 13 = 3 assignments
    // - conraiss 11 and 12 = 2 assignments
    // - conraiss 9 to end = 1 assignment
    const getExpectedTotalAssignments = (): number => {
        if (profile?.is_hod) return 4;
        const conrStr = profile?.conr || apc?.conraiss || '';
        const match = conrStr.match(/(\d+)/);
        const level = match ? parseInt(match[1], 10) : 0;
        if (level >= 13) return 3;
        if (level >= 11) return 2;
        return 1;
    };

    // Calculate active assignments count (assignments left based on grade quota minus postings)
    const calculateActiveAssignments = () => {
        if (!apc) return 0;
        const targetYear = selectedYear === 'All' ? (postings[0]?.year || '2026') : selectedYear;
        const yearPostingsCount = postings
            .filter(p => String(p.year) === String(targetYear))
            .reduce((sum, p) => sum + (p.assignments?.length || 0), 0);
        return Math.max(0, getExpectedTotalAssignments() - yearPostingsCount);
    };

    const totalAssignments = calculateActiveAssignments();

    // Filter postings based on selectedYear
    const displayedPostings = postings.filter(p => selectedYear === 'All' || String(p.year) === String(selectedYear));

    return (
        <div className={styles.container}>
            <header className={styles.header}>
                <div className={styles.headerContent}>
                    <div>
                        <h1 className={styles.title}>Posting History</h1>
                        <p className={styles.subtitle}>
                            {selectedYear === 'All'
                                ? 'View all your posting records and assignments'
                                : `View your posting records and assignments for ${selectedYear}`}
                        </p>
                    </div>
                    <div className={styles.yearSelectWrapper} title="Select Calendar Year">
                        <span className={styles.yearSelectLabel}>Year:</span>
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(e.target.value)}
                            className={styles.yearSelect}
                            aria-label="Filter Calendar Year"
                        >
                            <option value="All">All Years</option>
                            {availableYears.map(y => (
                                <option key={y} value={y}>{y}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </header>

            {error && (
                <div className={styles.alert} role="alert">
                    ⚠️ {error}
                </div>
            )}

            {/* Stats */}
            <section className={styles.statsSection}>
                <Card variant="elevated">
                    <CardContent>
                        <div className={styles.statsRow}>
                            <div className={styles.statItem}>
                                <span className={styles.statValue}>{totalAssignments}</span>
                                <span className={styles.statLabel}>
                                    {selectedYear === 'All' ? 'Assignments Left' : `${selectedYear} Assignments Left`}
                                </span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </section>

            {/* Postings List */}
            <section className={styles.listSection}>
                {displayedPostings.length === 0 ? (
                    <Card>
                        <CardContent>
                            <div className={styles.emptyState}>
                                <span className={styles.emptyIcon}>📍</span>
                                <h3 className={styles.emptyTitle}>
                                    {selectedYear === 'All' ? 'No Postings Found' : `No Postings Found for ${selectedYear}`}
                                </h3>
                                <p className={styles.emptyText}>
                                    {selectedYear === 'All'
                                        ? "You don't have any posting records yet."
                                        : `You don't have any posting records for ${selectedYear}.`}
                                </p>
                            </div>
                        </CardContent>
                    </Card>
                ) : (
                    <div className={styles.postingsList}>
                        {(() => {
                            const grouped = new Map<string, PostingData[]>();
                            [...displayedPostings].sort((a, b) => {
                                const yearA = parseInt(String(a.year || '0'));
                                const yearB = parseInt(String(b.year || '0'));
                                return yearB - yearA;
                            }).forEach(p => {
                                const year = String(p.year || 'N/A');
                                if (!grouped.has(year)) grouped.set(year, []);
                                grouped.get(year)!.push(p);
                            });

                            return Array.from(grouped.entries()).map(([year, yearPostings]) => {
                                const station = yearPostings[0]?.station || 'N/A';
                                const conraiss = yearPostings[0]?.conraiss || 'N/A';

                                const allAssignments: { assignment: string; mandate?: string; venue?: string; description?: string; remark?: string; postingId?: string }[] = [];
                                yearPostings.forEach(posting => {
                                    posting.assignments?.forEach((assignment, index) => {
                                        allAssignments.push({
                                            assignment,
                                            mandate: posting.mandates && posting.mandates.length > index ? String(posting.mandates[index]) : undefined,
                                            venue: posting.assignment_venue && posting.assignment_venue.length > index ? String(posting.assignment_venue[index]) : undefined,
                                            description: posting.description || undefined,
                                            remark: posting.remark || undefined,
                                            postingId: posting.id,
                                        });
                                    });
                                });

                                allAssignments.sort((a, b) => {
                                    const getRank = (name: string) => {
                                        const normalized = name.toLowerCase().trim();
                                        return APC_FIELD_KEYS.findIndex(key => {
                                            const code = key.replace(/_/g, '-');
                                            const fullName = getAssignmentName(code).toLowerCase().trim();
                                            return key.toLowerCase().trim() === normalized || code === normalized || fullName === normalized;
                                        });
                                    };
                                    return getRank(b.assignment) - getRank(a.assignment);
                                });

                                return (
                                    <Card key={year} className={styles.summaryCard}>
                                        <CardHeader>
                                            <CardTitle>{year}</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className={styles.detailsGrid}>
                                                <div className={styles.detailItem}>
                                                    <span className={styles.detailLabel}>Station</span>
                                                    <span className={styles.detailValue}>{station}</span>
                                                </div>
                                                <div className={styles.detailItem}>
                                                    <span className={styles.detailLabel}>CONRAISS</span>
                                                    <span className={styles.detailValue}>{conraiss}</span>
                                                </div>
                                            </div>

                                            {allAssignments.length > 0 && (
                                                <div className={styles.assignmentsGrid}>
                                                    {allAssignments.map((item, index) => (
                                                        <div key={`${item.postingId}-${index}`} className={styles.assignmentRow}>
                                                            <div className={styles.postingField}>
                                                                <span className={styles.fieldLabel}>Assignment</span>
                                                                <span className={`${styles.tag} ${styles.assignmentTag}`}>
                                                                    {item.assignment}
                                                                </span>
                                                            </div>

                                                            {item.mandate && (
                                                                <div className={styles.postingField}>
                                                                    <span className={styles.fieldLabel}>Mandate</span>
                                                                    <span className={styles.tag}>{item.mandate}</span>
                                                                </div>
                                                            )}

                                                            {item.venue && (
                                                                <div className={styles.postingField}>
                                                                    <span className={styles.fieldLabel}>Posting</span>
                                                                    <span className={`${styles.tag} ${styles.venueTag}`}>
                                                                        📍 {item.venue}
                                                                    </span>
                                                                </div>
                                                            )}

                                                            {item.description && (
                                                                <div className={styles.postingField}>
                                                                    <span className={styles.fieldLabel}>Description</span>
                                                                    <p className={styles.descriptionText}>{item.description}</p>
                                                                </div>
                                                            )}

                                                            {item.remark && (
                                                                <div className={styles.postingField}>
                                                                    <span className={styles.fieldLabel}>Remark</span>
                                                                    <p className={styles.descriptionText}>{item.remark}</p>
                                                                </div>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </CardContent>
                                    </Card>
                                );
                            });
                        })()}
                    </div>
                )}
            </section>
        </div>
    );
}
