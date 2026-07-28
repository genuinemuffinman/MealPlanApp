package com.genuinemuffinman.mealapp.data.local

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

@Dao
interface GroceryListItemDao {
    @Insert(onConflict = androidx.room.OnConflictStrategy.REPLACE)
    suspend fun insert(item: GroceryListItem): Long

    @Update
    suspend fun update(item: GroceryListItem)

    @Delete
    suspend fun delete(item: GroceryListItem)

    @Query("SELECT * FROM grocery_list_items WHERE householdId = :hid ORDER BY category ASC, isChecked ASC")
    fun observeAll(hid: String = "default"): Flow<List<GroceryListItem>>

    @Query("UPDATE grocery_list_items SET isChecked = :checked WHERE id = :id")
    suspend fun setChecked(id: Long, checked: Boolean)

    @Query("DELETE FROM grocery_list_items WHERE id = :id")
    suspend fun deleteById(id: Long)
}
