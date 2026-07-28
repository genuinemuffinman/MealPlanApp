package com.genuinemuffinman.mealapp.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import androidx.room.Delete
import kotlinx.coroutines.flow.Flow

@Dao
interface RecipeDao {
    @Insert
    suspend fun insert(recipe: Recipe): Long

    @Update
    suspend fun update(recipe: Recipe)

    @Delete
    suspend fun delete(recipe: Recipe)

    @Query("SELECT * FROM recipes ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<Recipe>>

    @Query("SELECT * FROM recipes WHERE id = :id")
    suspend fun getById(id: Long): Recipe?

    @Query("""
        SELECT * FROM recipes
        WHERE title LIKE '%' || :q || '%'
           OR instructionsJson LIKE '%' || :q || '%'
           OR dietaryTagsJson LIKE '%' || :q || '%'
        ORDER BY updatedAt DESC
    """)
    fun search(q: String): Flow<List<Recipe>>
}
