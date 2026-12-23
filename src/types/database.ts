import type { TreeSpecies, TreeStatus } from './planting'

// Synced with supabase/migrations/20261223051905_init_tree_tracker.sql.
// Direct INSERT/UPDATE on public.trees are revoked; use submit_tree and admin_set_tree_status RPCs.
export interface Database {
  public: {
    Tables: {
      admin_profiles: {
        Row: {
          id: string
          display_name: string
          organization: string | null
          created_at: string
          updated_at: string
        }
        Insert: Record<string, never>
        Update: {
          display_name?: string
          organization?: string | null
        }
        Relationships: []
      }
      trees: {
        Row: {
          id: string
          tracking_code: string
          full_name: string
          nim: string
          study_program: string
          species_common_name: TreeSpecies
          latitude: number
          longitude: number
          accuracy_meters: number
          gps_captured_at: string
          planted_at: string
          photo_storage_path: string
          notes: string | null
          status: TreeStatus
          reviewed_by: string | null
          reviewed_at: string | null
          review_note: string | null
          created_at: string
          updated_at: string
        }
        Insert: Record<string, never>
        Update: Record<string, never>
        Relationships: [
          {
            foreignKeyName: 'trees_reviewed_by_fkey'
            columns: ['reviewed_by']
            referencedRelation: 'admin_profiles'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: Record<string, never>
    Functions: {
      is_admin: {
        Args: Record<string, never>
        Returns: boolean
      }
      submit_tree: {
        Args: {
          p_full_name: string
          p_nim: string
          p_study_program: string
          p_species_common_name: TreeSpecies
          p_latitude: number
          p_longitude: number
          p_accuracy_meters: number
          p_gps_captured_at: string
          p_planted_at: string
          p_photo_storage_path: string
          p_notes?: string | null
        }
        Returns: {
          tracking_code: string
          status: TreeStatus
          created_at: string
        }[]
      }
      admin_set_tree_status: {
        Args: {
          p_tree_id: string
          p_status: Extract<TreeStatus, 'verified' | 'rejected'>
          p_review_note?: string | null
        }
        Returns: {
          id: string
          tracking_code: string
          status: TreeStatus
          reviewed_by: string | null
          reviewed_at: string | null
          review_note: string | null
          updated_at: string
        }[]
      }
      lookup_tree_by_tracking_code: {
        Args: {
          p_code: string
        }
        Returns: {
          tracking_code: string
          species_common_name: TreeSpecies
          latitude: number
          longitude: number
          accuracy_meters: number
          planted_at: string
          status: TreeStatus
          reviewed_at: string | null
          created_at: string
        }[]
      }
      get_public_tree_pins: {
        Args: Record<string, never>
        Returns: {
          id: string
          species_common_name: TreeSpecies
          latitude: number
          longitude: number
          accuracy_meters: number
          planted_at: string
          status: TreeStatus
        }[]
      }
    }
    Enums: {
      tree_status: TreeStatus
    }
    CompositeTypes: Record<string, never>
  }
}
